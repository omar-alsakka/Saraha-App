# Saraha App

Anonymous messaging API built with Node.js, TypeScript, Express and MongoDB with Mongoose.

## Setup

```
npm install
npm start
```

For development, run `npm run dev`. To run the API tests, start the server in one terminal with `npm run dev`, then run `npm test` in another terminal.

The server runs on port 3000.

OTP codes are printed in the server console.
Set `MONGO_URI` in `.env` to your MongoDB connection string before starting the server.

## Endpoints

### Auth

| Method | Path | Description |
|--------|------|-------------|
| POST | /auth/signup | Create account (username, email, password), no OTP required |
| POST | /auth/login | Login, returns JWT. If 2FA is on returns otp_required |
| POST | /auth/login/otp | Complete login with the OTP code (username, code) |
| POST | /auth/2fa/enable | Sends activation code to email (needs token) |
| POST | /auth/2fa/confirm | Confirms activation code, turns 2FA on (needs token) |

5 wrong passwords in a row = account banned for 5 minutes.

### Messages

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/messages | Send anonymous message (receiver_username, content) |
| GET | /api/messages | Inbox with received messages, identity hidden unless accepted |
| POST | /api/messages/:id/reveal-request | Ask sender to reveal identity |
| GET | /api/reveal-requests | Requests on my sent messages |
| POST | /api/reveal-requests/:id/accept | Accept: identity revealed + conversation opens |
| POST | /api/reveal-requests/:id/refuse | Reject: identity stays hidden |

### Conversations

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/conversations/:id/messages | Send message in conversation (content) |
| GET | /api/conversations/:id/messages | Get messages, only for the two participants |

After acceptance, the receiver can get the conversation ID from the accepted message in their inbox.
