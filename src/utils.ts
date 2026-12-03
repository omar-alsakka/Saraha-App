import { randomInt } from 'node:crypto'
import { NextFunction, Request, RequestHandler, Response } from 'express'

export function generateOtp(): string {
  return randomInt(100000, 1000000).toString()
}

export async function sendEmail(to: string, subject: string, body: string): Promise<void> {
  console.log(`[mail] to: ${to} | subject: ${subject} | body: ${body}`)
}

export function asyncHandler(handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next)
  }
}
