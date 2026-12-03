import 'dotenv/config'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { User, Otp, AnonymousMessage, IdentityRequest, Conversation } from './src/models'

const baseUrl = 'http://localhost:3000'

async function call(method: string, route: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const data = await response.json() as Record<string, any>
  return { status: response.status, data }
}

function check(name: string, condition: unknown): void {
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}`)
  if (!condition) process.exitCode = 1
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI as string)
  const stamp = Date.now()
  const senderName = `sender${stamp}`
  const receiverName = `receiver${stamp}`
  const sender = await call('POST', '/auth/signup', {
    username: senderName,
    email: `${senderName}@test.com`,
    password: 'pass123'
  })
  const receiver = await call('POST', '/auth/signup', {
    username: receiverName,
    email: `${receiverName}@test.com`,
    password: 'pass123'
  })
  check('signup returns token without OTP', sender.status === 201 && sender.data.token && receiver.data.token)
  const senderUser = await User.findOne({ username: senderName })
  const receiverUser = await User.findOne({ username: receiverName })

  const sent = await call('POST', '/api/messages', { receiver_username: receiverName, content: 'Anonymous test message' }, sender.data.token)
  const inbox = await call('GET', '/api/messages', undefined, receiver.data.token)
  check('message is sent anonymously', sent.status === 201 && inbox.data.find((item: any) => item.id === sent.data.message_id)?.identity === null)

  const request = await call('POST', `/api/messages/${sent.data.message_id}/reveal-request`, undefined, receiver.data.token)
  check('identity request starts pending', request.status === 201 && request.data.status === 'pending')

  const requests = await call('GET', '/api/reveal-requests', undefined, sender.data.token)
  check('sender can get received request', requests.status === 200 && requests.data.some((item: any) => item._id === request.data.request_id))

  const accepted = await call('POST', `/api/reveal-requests/${request.data.request_id}/accept`, undefined, sender.data.token)
  check('accept has no extra conversation id', accepted.status === 200 && !('conversation_id' in accepted.data))
  const updatedInbox = await call('GET', '/api/messages', undefined, receiver.data.token)
  const revealedMessage = updatedInbox.data.find((item: any) => item.id === sent.data.message_id)
  check('identity shown only after acceptance', revealedMessage?.identity?.username === senderName)

  const conversation = await Conversation.findOne({ message_id: sent.data.message_id })
  const conversationId = conversation?.id
  check('conversation linked to original message', Boolean(conversationId && conversation?.message_id.toString() === sent.data.message_id))
  const sentChat = await call('POST', `/api/conversations/${conversationId}/messages`, { content: 'Conversation test' }, sender.data.token)
  const readChat = await call('GET', `/api/conversations/${conversationId}/messages`, undefined, receiver.data.token)
  check('both participants can send and read', sentChat.status === 201 && readChat.status === 200 && readChat.data.length === 1)

  const outsider = await call('POST', '/auth/signup', {
    username: `outsider${stamp}`,
    email: `outsider${stamp}@test.com`,
    password: 'pass123'
  })
  const blockedRead = await call('GET', `/api/conversations/${conversationId}/messages`, undefined, outsider.data.token)
  const blockedSend = await call('POST', `/api/conversations/${conversationId}/messages`, { content: 'Not allowed' }, outsider.data.token)
  check('outsider cannot access conversation', blockedRead.status === 403 && blockedSend.status === 403)

  const blockedName = `blocked${stamp}`
  await User.create({ username: blockedName, email: `${blockedName}@test.com`, password: bcrypt.hashSync('rightpass', 10) })
  for (let attempt = 0; attempt < 5; attempt++) {
    await call('POST', '/auth/login', { username: blockedName, password: 'wrongpass' })
  }
  const stillBlocked = await call('POST', '/auth/login', { username: blockedName, password: 'rightpass' })
  check('five wrong passwords lock account', stillBlocked.status === 423)
  await User.updateOne({ username: blockedName }, { locked_until: new Date(Date.now() - 1000) })
  const afterBan = await call('POST', '/auth/login', { username: blockedName, password: 'rightpass' })
  check('account can login after ban expires', afterBan.status === 200 && afterBan.data.token)

  const enabled = await call('POST', '/auth/2fa/enable', undefined, receiver.data.token)
  let user = await User.findOne({ username: receiverName })
  let otp = await Otp.findOne({ user_id: user?._id, purpose: 'enable', used: false }).sort({ createdAt: -1 })
  const confirmed = await call('POST', '/auth/2fa/confirm', { code: otp?.code }, receiver.data.token)
  check('2FA activation OTP verification', enabled.status === 200 && confirmed.status === 200)
  const login = await call('POST', '/auth/login', { username: receiverName, password: 'pass123' })
  otp = await Otp.findOne({ user_id: user?._id, purpose: 'login', used: false }).sort({ createdAt: -1 })
  const loginConfirmed = await call('POST', '/auth/login/otp', { username: receiverName, code: otp?.code })
  check('2FA login returns token only after OTP', login.data.otp_required && !login.data.token && loginConfirmed.data.token)

  const rejectedMessage = await AnonymousMessage.create({ sender_id: senderUser?._id, receiver_id: receiverUser?._id, content: 'rejection test' })
  const rejectRequest = await IdentityRequest.create({ message_id: rejectedMessage._id, receiver_id: receiverUser?._id })
  const rejected = await call('POST', `/api/reveal-requests/${rejectRequest.id}/refuse`, undefined, sender.data.token)
  check('reject stores rejected status', rejected.status === 200 && (await IdentityRequest.findById(rejectRequest.id))?.status === 'rejected')

  await User.deleteMany({ username: { $in: [senderName, receiverName, `outsider${stamp}`, blockedName] } })
  await Otp.deleteMany({ user_id: { $in: [senderUser?._id, receiverUser?._id] } })
  await AnonymousMessage.deleteMany({ _id: { $in: [sent.data.message_id, rejectedMessage._id] } })
  await IdentityRequest.deleteMany({ _id: { $in: [request.data.request_id, rejectRequest._id] } })
  await Conversation.deleteMany({ _id: conversationId })
  await mongoose.disconnect()
  console.log('Tests finished')
}

main().catch(async (error: unknown) => {
  console.error(error)
  await mongoose.disconnect()
  process.exitCode = 1
})
