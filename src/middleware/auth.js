const jwt = require('jsonwebtoken')
const { getRedis } = require('../config/redis')
const revokedTokens = new Set()

function requireAuth(req, res, next) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) return res.status(401).json({ error: 'Missing token' })
  const token = header.slice(7)
  if (revokedTokens.has(token)) return res.status(401).json({ error: 'Token is no longer valid' })
  Promise.resolve(getRedis()?.get(`logout:${token}`)).then((revoked) => {
    if (revoked) return res.status(401).json({ error: 'Token is no longer valid' })
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET)
      next()
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' })
    }
  }).catch(next)
}

module.exports = { requireAuth, revokedTokens }
