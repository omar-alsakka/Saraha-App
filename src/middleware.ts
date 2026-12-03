import { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { AuthRequest, TokenUser } from './models'

const jwtSecret = process.env.JWT_SECRET || 'saraha-secret-key-change-me'

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing token' })
    return
  }

  try {
    const token = header.split(' ')[1]
    const payload = jwt.verify(token, jwtSecret) as TokenUser
    ;(req as unknown as AuthRequest).user = payload
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
