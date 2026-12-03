const jwt = require('jsonwebtoken')

function createToken(user) {
  return jwt.sign({ id: user._id.toString(), username: user.username }, process.env.JWT_SECRET, { expiresIn: '24h' })
}

function tokenExpiry(token) {
  const payload = jwt.decode(token)
  return payload && payload.exp ? Math.max(payload.exp - Math.floor(Date.now() / 1000), 1) : 1
}

module.exports = { createToken, tokenExpiry }
