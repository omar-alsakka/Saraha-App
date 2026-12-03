import 'dotenv/config'
import express, { ErrorRequestHandler } from 'express'
import authRoutes from './src/auth'
import messageRoutes from './src/messages'
import { connectDatabase } from './src/database'

const app = express()

app.use(express.json())
app.use('/auth', authRoutes)
app.use('/api', messageRoutes)

const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong' })
}

app.use(errorHandler)

const port = Number(process.env.PORT) || 3000

connectDatabase().then(() => {
  app.listen(port, () => {
    console.log(`Saraha running on port ${port}`)
  })
}).catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
