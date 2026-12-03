const express = require('express')
const { Message, Conversation, IdentityRequest, User } = require('../models')
const { requireAuth } = require('../middleware/auth')
const validate = require('../middleware/validate')
const { content, sendMessage } = require('../validators/schemas')
const { asyncHandler } = require('../services/helpers')
const { getCached, setCached, deleteCached } = require('../services/cache')

const router = express.Router()

router.post('/messages', requireAuth, validate(sendMessage), asyncHandler(async (req, res) => {
  const receiver = await User.findOne({ username: req.body.receiver_username, is_deleted: false })
  if (!receiver) return res.status(404).json({ error: 'Receiver not found' })
  if (receiver.id === req.user.id) return res.status(400).json({ error: "You can't send a message to yourself" })
  const message = await Message.create({
    sender_id: req.user.id,
    receiver_id: receiver._id,
    content: req.body.content,
    visibility: req.body.visibility
  })
  await deleteCached(`messages:${receiver.id}`)
  res.status(201).json({ message_id: message.id })
}))

router.get('/messages', requireAuth, asyncHandler(async (req, res) => {
  const cacheKey = `messages:${req.user.id}`
  const cached = await getCached(cacheKey)
  if (cached) return res.json(cached)
  const messages = await Message.find({ receiver_id: req.user.id, is_deleted: false, is_archived: false }).sort({ createdAt: -1 })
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
      visibility: message.visibility,
      created_at: message.createdAt,
      identity,
      conversation_id: conversationId,
      request_status: request?.status ?? null
    }
  }))
  await setCached(cacheKey, items)
  res.json(items)
}))

router.get('/messages/public/:username', asyncHandler(async (req, res) => {
  const receiver = await User.findOne({ username: req.params.username, is_deleted: false })
  if (!receiver) return res.status(404).json({ error: 'User not found' })
  const messages = await Message.find({ receiver_id: receiver._id, visibility: 'public', is_deleted: false, is_archived: false })
    .select('content createdAt')
    .sort({ createdAt: -1 })
  res.json(messages)
}))

router.delete('/messages/:id', requireAuth, asyncHandler(async (req, res) => {
  const message = await Message.findOne({ _id: req.params.id, receiver_id: req.user.id, is_deleted: false })
  if (!message) return res.status(404).json({ error: 'Message not found' })
  message.is_archived = true
  await message.save()
  await deleteCached(`messages:${req.user.id}`)
  res.json({ message: 'Message archived' })
}))

router.post('/messages/:id/reveal-request', requireAuth, asyncHandler(async (req, res) => {
  const message = await Message.findById(req.params.id)
  if (!message || message.is_deleted) return res.status(404).json({ error: 'Message not found' })
  if (message.receiver_id.toString() !== req.user.id) return res.status(403).json({ error: 'Not your message' })
  const existing = await IdentityRequest.findOne({ message_id: message._id })
  if (existing) return res.status(409).json({ error: 'Request already exists', status: existing.status })
  const request = await IdentityRequest.create({ message_id: message._id, receiver_id: req.user.id })
  res.status(201).json({ request_id: request.id, status: request.status })
}))

router.get('/reveal-requests', requireAuth, asyncHandler(async (req, res) => {
  const messages = await Message.find({ sender_id: req.user.id }).select('_id content')
  const requests = await IdentityRequest.find({ message_id: { $in: messages.map((message) => message._id) } }).sort({ createdAt: -1 })
  res.json(requests.map((request) => ({
    ...request.toObject(),
    message_content: messages.find((message) => message.id === request.message_id.toString())?.content
  })))
}))

router.post('/reveal-requests/:id/accept', requireAuth, asyncHandler(async (req, res) => {
  const request = await IdentityRequest.findById(req.params.id)
  if (!request) return res.status(404).json({ error: 'Request not found' })
  const message = await Message.findById(request.message_id)
  if (!message || message.sender_id.toString() !== req.user.id) return res.status(403).json({ error: 'Not your message' })
  if (request.status !== 'pending') return res.status(400).json({ error: `Already ${request.status}` })
  request.status = 'accepted'
  await request.save()
  await Conversation.create({ message_id: message._id, user1_id: message.sender_id, user2_id: message.receiver_id })
  await deleteCached(`messages:${message.receiver_id}`)
  res.json({ message: 'Identity revealed and conversation opened' })
}))

router.post('/reveal-requests/:id/reject', requireAuth, asyncHandler(async (req, res) => {
  const request = await IdentityRequest.findById(req.params.id)
  if (!request) return res.status(404).json({ error: 'Request not found' })
  const message = await Message.findById(request.message_id)
  if (!message || message.sender_id.toString() !== req.user.id) return res.status(403).json({ error: 'Not your message' })
  if (request.status !== 'pending') return res.status(400).json({ error: `Already ${request.status}` })
  request.status = 'rejected'
  await request.save()
  res.json({ message: 'Identity stays hidden' })
}))

router.post('/conversations/:id/messages', requireAuth, validate(content), asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.id)
  if (!conversation) return res.status(404).json({ error: 'Conversation not found' })
  if (conversation.user1_id.toString() !== req.user.id && conversation.user2_id.toString() !== req.user.id) {
    return res.status(403).json({ error: 'Not part of this conversation' })
  }
  conversation.messages.push({ sender_id: req.user.id, content: req.body.content })
  const saved = await conversation.save()
  res.status(201).json({ message_id: saved.messages[saved.messages.length - 1].id })
}))

router.get('/conversations/:id/messages', requireAuth, asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.id)
  if (!conversation) return res.status(404).json({ error: 'Conversation not found' })
  if (conversation.user1_id.toString() !== req.user.id && conversation.user2_id.toString() !== req.user.id) {
    return res.status(403).json({ error: 'Not part of this conversation' })
  }
  res.json(conversation.messages)
}))

module.exports = router
