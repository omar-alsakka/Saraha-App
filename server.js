require('dotenv').config()
const express = require('express')
const authRoutes = require('./src/auth')
const messageRoutes = require('./src/messages')
const connectDatabase = require('./src/database')

const app = express()

app.use(express.json())
app.use('/auth', authRoutes)
app.use('/api', messageRoutes)

app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong' })
})

const port = Number(process.env.PORT) || 3000

connectDatabase().then(() => {
  app.listen(port, () => {
    console.log(`Saraha running on port ${port}`)
  })
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
})
