const jwt = require('jsonwebtoken')

const jwtSecret = process.env.JWT_SECRET || 'saraha-secret-key-change-me'

function requireAuth(req, res, next) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing token' })
    return
  }

  try {
    req.user = jwt.verify(header.split(' ')[1], jwtSecret)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}

module.exports = { requireAuth }
