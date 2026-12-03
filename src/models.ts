import mongoose, { Schema } from 'mongoose'

const userSchema = new Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  two_factor_enabled: { type: Boolean, default: false },
  failed_attempts: { type: Number, default: 0 },
  locked_until: { type: Date, default: null }
}, { timestamps: true })

const otpSchema = new Schema({
  user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  code: { type: String, required: true },
  purpose: { type: String, enum: ['enable', 'login'], required: true },
  expires_at: { type: Date, required: true },
  used: { type: Boolean, default: false }
}, { timestamps: true })

const anonymousMessageSchema = new Schema({
  sender_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  receiver_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true }
}, { timestamps: true })

const identityRequestSchema = new Schema({
  message_id: { type: Schema.Types.ObjectId, ref: 'AnonymousMessage', required: true, unique: true },
  receiver_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' }
}, { timestamps: true })

const conversationMessageSchema = new Schema({
  sender_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true },
  created_at: { type: Date, default: Date.now }
})

const conversationSchema = new Schema({
  message_id: { type: Schema.Types.ObjectId, ref: 'AnonymousMessage', required: true },
  user1_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  user2_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  messages: { type: [conversationMessageSchema], default: [] }
}, { timestamps: true })

export interface TokenUser {
  id: string
  username: string
}

export interface AuthRequest extends Express.Request {
  user: TokenUser
}

export const User = mongoose.models.User || mongoose.model('User', userSchema)
export const Otp = mongoose.models.Otp || mongoose.model('Otp', otpSchema)
export const AnonymousMessage = mongoose.models.AnonymousMessage || mongoose.model('AnonymousMessage', anonymousMessageSchema)
export const IdentityRequest = mongoose.models.IdentityRequest || mongoose.model('IdentityRequest', identityRequestSchema)
export const Conversation = mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema)
