const { randomInt } = require('node:crypto')

function generateOtp() {
  return randomInt(100000, 1000000).toString()
}

async function sendEmail(to, subject, body) {
  console.log(`[mail] to: ${to} | subject: ${subject} | body: ${body}`)
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

module.exports = { generateOtp, sendEmail, asyncHandler }
