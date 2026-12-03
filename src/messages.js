const express = require('express')
const { AnonymousMessage, Conversation, IdentityRequest, User } = require('./models')
const { asyncHandler } = require('./utils')
const { requireAuth } = require('./middleware')

const router = express.Router()

router.post('/messages', requireAuth, asyncHandler(async (req, res) => {
  const { receiver_username, content } = req.body
  if (!receiver_username || !content) {
    res.status(400).json({ error: 'receiver_username and content are required' })
    return
  }

  const receiver = await User.findOne({ username: receiver_username })
  if (!receiver) {
    res.status(404).json({ error: 'Receiver not found' })
    return
  }
  if (receiver.id === req.user.id) {
    res.status(400).json({ error: "You can't send a message to yourself" })
    return
  }

  const message = await AnonymousMessage.create({ sender_id: req.user.id, receiver_id: receiver._id, content })
  res.status(201).json({ message: 'Sent anonymously', message_id: message.id })
}))

router.get('/messages', requireAuth, asyncHandler(async (req, res) => {
  const messages = await AnonymousMessage.find({ receiver_id: req.user.id }).sort({ createdAt: -1 })
  const items = await Promise.all(messages.map(async (message) => {
    const request = await IdentityRequest.findOne({ message_id: message._id })
    let identity = null
    let conversationId = null
    if (request?.status === 'accepted') {
      const sender = await User.findById(message.sender_id).select('username')
      identity = sender ? { id: sender.id, username: sender.username } : null
      const conversation = await Conversation.findOne({ message_id: message._id }).select('_id')
      conversationId = conversation?.id ?? null
    }
    return {
      id: message.id,
      content: message.content,
      created_at: message.createdAt,
      identity,
      conversation_id: conversationId,
      request_status: request?.status ?? null
    }
  }))
  res.json(items)
}))

router.post('/messages/:id/reveal-request', requireAuth, asyncHandler(async (req, res) => {
  const message = await AnonymousMessage.findById(req.params.id)
  if (!message) {
    res.status(404).json({ error: 'Message not found' })
    return
  }
  if (message.receiver_id.toString() !== req.user.id) {
    res.status(403).json({ error: 'Not your message' })
    return
  }

  const existing = await IdentityRequest.findOne({ message_id: message._id })
  if (existing) {
    res.status(409).json({ error: 'Request already exists', status: existing.status })
    return
  }
  const request = await IdentityRequest.create({ message_id: message._id, receiver_id: req.user.id })
  res.status(201).json({ message: 'Request sent', request_id: request.id, status: request.status })
}))

router.get('/reveal-requests', requireAuth, asyncHandler(async (req, res) => {
  const messages = await AnonymousMessage.find({ sender_id: req.user.id }).select('_id content')
  const requests = await IdentityRequest.find({ message_id: { $in: messages.map((message) => message._id) } }).sort({ createdAt: -1 })
  res.json(requests.map((request) => ({
    ...request.toObject(),
    message_content: messages.find((message) => message.id === request.message_id.toString())?.content
  })))
}))

router.post('/reveal-requests/:id/accept', requireAuth, asyncHandler(async (req, res) => {
  const request = await IdentityRequest.findById(req.params.id)
  if (!request) {
    res.status(404).json({ error: 'Request not found' })
    return
  }
  const message = await AnonymousMessage.findById(request.message_id)
  if (!message || message.sender_id.toString() !== req.user.id) {
    res.status(403).json({ error: 'Not your message' })
    return
  }
  if (request.status !== 'pending') {
    res.status(400).json({ error: `Already ${request.status}` })
    return
  }

  request.status = 'accepted'
  await request.save()
  await Conversation.create({ message_id: message._id, user1_id: message.sender_id, user2_id: message.receiver_id })
  res.json({ message: 'Identity revealed and conversation opened' })
}))

router.post('/reveal-requests/:id/refuse', requireAuth, asyncHandler(async (req, res) => {
  const request = await IdentityRequest.findById(req.params.id)
  if (!request) {
    res.status(404).json({ error: 'Request not found' })
    return
  }
  const message = await AnonymousMessage.findById(request.message_id)
  if (!message || message.sender_id.toString() !== req.user.id) {
    res.status(403).json({ error: 'Not your message' })
    return
  }
  if (request.status !== 'pending') {
    res.status(400).json({ error: `Already ${request.status}` })
    return
  }

  request.status = 'rejected'
  await request.save()
  res.json({ message: 'Identity stays hidden' })
}))

router.post('/conversations/:id/messages', requireAuth, asyncHandler(async (req, res) => {
  const { content } = req.body
  if (!content) {
    res.status(400).json({ error: 'content is required' })
    return
  }
  const conversation = await Conversation.findById(req.params.id)
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found' })
    return
  }
  if (conversation.user1_id.toString() !== req.user.id && conversation.user2_id.toString() !== req.user.id) {
    res.status(403).json({ error: 'Not part of this conversation' })
    return
  }

  conversation.messages.push({ sender_id: req.user.id, content, created_at: new Date() })
  const saved = await conversation.save()
  const sentMessage = saved.messages[saved.messages.length - 1]
  res.status(201).json({ message: 'Sent', message_id: sentMessage.id })
}))

router.get('/conversations/:id/messages', requireAuth, asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.id)
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found' })
    return
  }
  if (conversation.user1_id.toString() !== req.user.id && conversation.user2_id.toString() !== req.user.id) {
    res.status(403).json({ error: 'Not part of this conversation' })
    return
  }
  res.json(conversation.messages)
}))

module.exports = router
