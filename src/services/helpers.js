const { randomInt } = require('node:crypto')

function generateOtp() {
  return randomInt(100000, 1000000).toString()
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)
}

module.exports = { generateOtp, asyncHandler }
