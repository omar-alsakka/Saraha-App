const { getRedis } = require('../config/redis')

async function getCached(key) {
  const redis = getRedis()
  if (!redis) return null
  const value = await redis.get(key)
  return value ? JSON.parse(value) : null
}

async function setCached(key, value, seconds = 60) {
  const redis = getRedis()
  if (redis) await redis.set(key, JSON.stringify(value), { EX: seconds })
}

async function deleteCached(key) {
  const redis = getRedis()
  if (redis) await redis.del(key)
}

module.exports = { getCached, setCached, deleteCached }
