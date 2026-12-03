const { createClient } = require('redis')

let client

async function connectRedis() {
  if (!process.env.REDIS_URL) return
  client = createClient({ url: process.env.REDIS_URL })
  client.on('error', (error) => console.error('Redis error:', error.message))
  try {
    await client.connect()
  } catch (error) {
    console.error('Redis is unavailable; continuing without cache:', error.message)
    client = null
  }
}

function getRedis() {
  return client
}

module.exports = { connectRedis, getRedis }
