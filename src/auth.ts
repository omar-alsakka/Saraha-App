import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { AuthRequest, Otp, User } from './models'
import { asyncHandler, generateOtp, sendEmail } from './utils'
import { requireAuth } from './middleware'

const router = Router()
const jwtSecret = process.env.JWT_SECRET || 'saraha-secret-key-change-me'

function signToken(user: { _id: string; username: string }): string {
  return jwt.sign({ id: user._id, username: user.username }, jwtSecret, { expiresIn: '24h' })
}

router.post('/signup', asyncHandler(async (req, res) => {
  const { username, email, password } = req.body as Record<string, string>
  if (!username || !email || !password) {
    res.status(400).json({ error: 'username, email and password are required' })
    return
  }

  const exists = await User.findOne({ $or: [{ username }, { email }] })
  if (exists) {
    res.status(409).json({ error: 'username or email already taken' })
    return
  }

  const user = await User.create({ username, email, password: bcrypt.hashSync(password, 10) })
  res.status(201).json({ token: signToken(user) })
}))

router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body as Record<string, string>
  if (!username || !password) {
    res.status(400).json({ error: 'username and password are required' })
    return
  }

  const user = await User.findOne({ username })
  if (!user) {
    res.status(401).json({ error: 'Wrong username or password' })
    return
  }

  if (user.locked_until && user.locked_until.getTime() > Date.now()) {
    const waitSec = Math.ceil((user.locked_until.getTime() - Date.now()) / 1000)
    res.status(423).json({ error: `Too many attempts, try again in ${waitSec} seconds` })
    return
  }

  if (!bcrypt.compareSync(password, user.password)) {
    user.failed_attempts += 1
    if (user.failed_attempts >= 5) {
      user.failed_attempts = 0
      user.locked_until = new Date(Date.now() + 5 * 60 * 1000)
      await user.save()
      res.status(423).json({ error: 'Too many wrong passwords, account banned for 5 minutes' })
      return
    }
    await user.save()
    res.status(401).json({ error: 'Wrong username or password', attempts_left: 5 - user.failed_attempts })
    return
  }

  user.failed_attempts = 0
  user.locked_until = null
  await user.save()

  if (user.two_factor_enabled) {
    const code = generateOtp()
    await Otp.create({ user_id: user._id, code, purpose: 'login', expires_at: new Date(Date.now() + 5 * 60 * 1000) })
    await sendEmail(user.email, 'Saraha login code', `Your code is ${code}`)
    res.json({ message: '2FA required', otp_required: true })
    return
  }

  res.json({ token: signToken(user) })
}))

router.post('/login/otp', asyncHandler(async (req, res) => {
  const { username, code } = req.body as Record<string, string>
  if (!username || !code) {
    res.status(400).json({ error: 'username and code are required' })
    return
  }

  const user = await User.findOne({ username })
  if (!user || !user.two_factor_enabled) {
    res.status(400).json({ error: 'No pending 2FA login for this user' })
    return
  }

  const otp = await Otp.findOne({ user_id: user._id, purpose: 'login', used: false }).sort({ createdAt: -1 })
  if (!otp) {
    res.status(400).json({ error: 'No code found, try login again' })
    return
  }
  if (otp.expires_at < new Date()) {
    res.status(400).json({ error: 'Code expired, try login again' })
    return
  }
  if (otp.code !== code) {
    res.status(400).json({ error: 'Wrong code' })
    return
  }

  otp.used = true
  await otp.save()
  res.json({ token: signToken(user) })
}))

router.post('/2fa/enable', requireAuth, asyncHandler(async (req, res) => {
  const authReq = req as unknown as AuthRequest
  const user = await User.findById(authReq.user.id)
  if (!user) {
    res.status(401).json({ error: 'Invalid user' })
    return
  }
  if (user.two_factor_enabled) {
    res.status(400).json({ error: '2FA already enabled' })
    return
  }

  const code = generateOtp()
  await Otp.create({ user_id: user._id, code, purpose: 'enable', expires_at: new Date(Date.now() + 5 * 60 * 1000) })
  await sendEmail(user.email, 'Saraha 2FA activation', `Your code is ${code}`)
  res.json({ message: 'Code sent to your email' })
}))

router.post('/2fa/confirm', requireAuth, asyncHandler(async (req, res) => {
  const authReq = req as unknown as AuthRequest
  const { code } = req.body as { code?: string }
  if (!code) {
    res.status(400).json({ error: 'code is required' })
    return
  }

  const user = await User.findById(authReq.user.id)
  if (!user) {
    res.status(401).json({ error: 'Invalid user' })
    return
  }
  const otp = await Otp.findOne({ user_id: user._id, purpose: 'enable', used: false }).sort({ createdAt: -1 })
  if (!otp || otp.code !== code) {
    res.status(400).json({ error: 'Wrong code' })
    return
  }
  if (otp.expires_at < new Date()) {
    res.status(400).json({ error: 'Code expired' })
    return
  }

  otp.used = true
  user.two_factor_enabled = true
  await Promise.all([otp.save(), user.save()])
  res.json({ message: '2FA enabled' })
}))

export default router
