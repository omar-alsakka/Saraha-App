const express = require('express')
const { User } = require('../models')
const { requireAuth } = require('../middleware/auth')
const validate = require('../middleware/validate')
const { profile } = require('../validators/schemas')
const { asyncHandler } = require('../services/helpers')
const { getCached, setCached, deleteCached } = require('../services/cache')

const router = express.Router()

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const cached = await getCached(`profile:${req.user.id}`)
  if (cached) return res.json(cached)
  const user = await User.findById(req.user.id).select('username email email_verified two_factor_enabled')
  if (!user || user.is_deleted) return res.status(404).json({ error: 'User not found' })
  const result = user.toObject()
  await setCached(`profile:${req.user.id}`, result)
  res.json(result)
}))

router.patch('/me', requireAuth, validate(profile), asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id)
  if (!user || user.is_deleted) return res.status(404).json({ error: 'User not found' })
  if (req.body.username) user.username = req.body.username
  await user.save()
  await deleteCached(`profile:${req.user.id}`)
  res.json({ id: user.id, username: user.username, email: user.email })
}))

router.delete('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id)
  if (!user) return res.status(404).json({ error: 'User not found' })
  user.is_deleted = true
  user.username = `deleted_${user.id}`
  user.email = `deleted_${user.id}@invalid.local`
  await user.save()
  await deleteCached(`profile:${req.user.id}`)
  res.json({ message: 'Profile deleted' })
}))

module.exports = router
