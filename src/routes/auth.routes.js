const express = require('express')
const bcrypt = require('bcryptjs')
const { User, Otp } = require('../models')
const { requireAuth, revokedTokens } = require('../middleware/auth')
const validate = require('../middleware/validate')
const schemas = require('../validators/schemas')
const { asyncHandler, generateOtp } = require('../services/helpers')
const { sendEmail } = require('../services/email')
const { createToken, tokenExpiry } = require('../services/tokens')
const { getRedis } = require('../config/redis')

const router = express.Router()

async function createOtp(user, purpose, subject) {
  const code = generateOtp()
  await Otp.create({ user_id: user._id, code, purpose, expires_at: new Date(Date.now() + 5 * 60 * 1000) })
  await sendEmail(user.email, subject, `Your verification code is ${code}`)
}

router.post('/register', validate(schemas.register), asyncHandler(async (req, res) => {
  const { username, email, password } = req.body
  if (await User.findOne({ $or: [{ username }, { email }] })) return res.status(409).json({ error: 'Username or email already exists' })
  const user = await User.create({ username, email, password: await bcrypt.hash(password, 10) })
  await createOtp(user, 'verify-email', 'Verify your Saraha account')
  res.status(201).json({ message: 'Verification code sent' })
}))

router.post('/verify-email', validate(schemas.emailCode), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email })
  const otp = user && await Otp.findOne({ user_id: user._id, purpose: 'verify-email', used: false }).sort({ createdAt: -1 })
  if (!user || !otp || otp.code !== req.body.code || otp.expires_at < new Date()) return res.status(400).json({ error: 'Invalid or expired code' })
  user.email_verified = true
  otp.used = true
  await Promise.all([user.save(), otp.save()])
  res.json({ token: createToken(user) })
}))

router.post('/send-otp', validate(schemas.emailOnly), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email, email_verified: false })
  if (!user) return res.status(404).json({ error: 'Unverified account not found' })
  await createOtp(user, 'verify-email', 'Verify your Saraha account')
  res.json({ message: 'Verification code sent' })
}))

router.post('/login', validate(schemas.login), asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: req.body.username, is_deleted: false })
  if (!user) return res.status(401).json({ error: 'Wrong username or password' })
  if (!user.email_verified) return res.status(403).json({ error: 'Verify your email first' })
  if (user.locked_until && user.locked_until > new Date()) {
    const waitSec = Math.ceil((user.locked_until.getTime() - Date.now()) / 1000)
    return res.status(423).json({ error: `Too many attempts, try again in ${waitSec} seconds` })
  }
  if (!user.password || !await bcrypt.compare(req.body.password, user.password)) {
    user.failed_attempts += 1
    if (user.failed_attempts >= 5) {
      user.failed_attempts = 0
      user.locked_until = new Date(Date.now() + 5 * 60 * 1000)
      await user.save()
      return res.status(423).json({ error: 'Too many wrong passwords, account banned for 5 minutes' })
    }
    await user.save()
    return res.status(401).json({ error: 'Wrong username or password', attempts_left: 5 - user.failed_attempts })
  }
  user.failed_attempts = 0
  user.locked_until = null
  await user.save()
  if (user.two_factor_enabled) {
    await createOtp(user, 'login-2fa', 'Saraha login verification')
    return res.json({ otp_required: true })
  }
  res.json({ token: createToken(user) })
}))

router.post('/login/otp', validate(schemas.emailCode), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email, two_factor_enabled: true })
  const otp = user && await Otp.findOne({ user_id: user._id, purpose: 'login-2fa', used: false }).sort({ createdAt: -1 })
  if (!user || !otp || otp.code !== req.body.code || otp.expires_at < new Date()) return res.status(400).json({ error: 'Invalid or expired code' })
  otp.used = true
  await otp.save()
  res.json({ token: createToken(user) })
}))

router.post('/2fa/enable', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id)
  if (!user) return res.status(404).json({ error: 'User not found' })
  if (user.two_factor_enabled) return res.status(400).json({ error: '2FA already enabled' })
  await createOtp(user, 'enable-2fa', 'Enable Saraha 2-step verification')
  res.json({ message: 'Verification code sent' })
}))

router.post('/2fa/confirm', requireAuth, validate(schemas.code), asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id)
  const otp = user && await Otp.findOne({ user_id: user._id, purpose: 'enable-2fa', used: false }).sort({ createdAt: -1 })
  if (!user || !otp || otp.code !== req.body.code || otp.expires_at < new Date()) return res.status(400).json({ error: 'Invalid or expired code' })
  user.two_factor_enabled = true
  otp.used = true
  await Promise.all([user.save(), otp.save()])
  res.json({ message: '2FA enabled' })
}))

router.post('/forgot-password', validate(schemas.emailOnly), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email, is_deleted: false })
  if (!user) return res.status(404).json({ error: 'Account not found' })
  await createOtp(user, 'reset-password', 'Reset your Saraha password')
  res.json({ message: 'Password reset code sent' })
}))

router.post('/reset-password', validate(schemas.resetPassword), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email })
  const otp = user && await Otp.findOne({ user_id: user._id, purpose: 'reset-password', used: false }).sort({ createdAt: -1 })
  if (!user || !otp || otp.code !== req.body.code || otp.expires_at < new Date()) return res.status(400).json({ error: 'Invalid or expired code' })
  user.password = await bcrypt.hash(req.body.password, 10)
  user.failed_attempts = 0
  user.locked_until = null
  otp.used = true
  await Promise.all([user.save(), otp.save()])
  res.json({ message: 'Password reset' })
}))

router.post('/google', validate(schemas.google), asyncHandler(async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google login is not configured' })
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(req.body.idToken)}`)
  if (!response.ok) return res.status(401).json({ error: 'Invalid Google token' })
  const payload = await response.json()
  if (payload.aud !== process.env.GOOGLE_CLIENT_ID || !payload.email || payload.email_verified !== 'true') {
    return res.status(401).json({ error: 'Google account email is not verified' })
  }
  let user = await User.findOne({ $or: [{ google_id: payload.sub }, { email: payload.email }] })
  if (!user) user = await User.create({ email: payload.email, username: payload.email.split('@')[0], google_id: payload.sub, email_verified: true })
  if (!user.google_id) user.google_id = payload.sub
  user.email_verified = true
  await user.save()
  res.json({ token: createToken(user) })
}))

router.post('/logout', requireAuth, asyncHandler(async (req, res) => {
  const token = req.headers.authorization.slice(7)
  const redis = require('../config/redis').getRedis()
  if (redis) await redis.set(`logout:${token}`, '1', { EX: tokenExpiry(token) })
  else revokedTokens.add(token)
  res.json({ message: 'Logged out' })
}))

module.exports = router
