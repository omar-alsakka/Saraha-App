require('dotenv').config()
const express = require('express')
const authRoutes = require('./src/routes/auth.routes')
const messageRoutes = require('./src/routes/message.routes')
const profileRoutes = require('./src/routes/profile.routes')
const connectDatabase = require('./src/config/database')
const { connectRedis } = require('./src/config/redis')

const app = express()

app.use(express.json())
app.use('/auth', authRoutes)
app.use('/api', messageRoutes)
app.use('/api/profile', profileRoutes)

app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong' })
})

const port = Number(process.env.PORT) || 3000

Promise.all([connectDatabase(), connectRedis()]).then(() => {
  app.listen(port, () => {
    console.log(`Saraha running on port ${port}`)
  })
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
})
