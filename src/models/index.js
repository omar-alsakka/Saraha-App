const mongoose = require('mongoose')
const { Schema } = mongoose

const userSchema = new Schema({
  username: { type: String, unique: true, sparse: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, default: null },
  google_id: { type: String, unique: true, sparse: true },
  email_verified: { type: Boolean, default: false },
  two_factor_enabled: { type: Boolean, default: false },
  failed_attempts: { type: Number, default: 0 },
  locked_until: { type: Date, default: null },
  reset_token: { type: String, default: null },
  reset_expires: { type: Date, default: null },
  is_deleted: { type: Boolean, default: false }
}, { timestamps: true })

const otpSchema = new Schema({
  user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  code: { type: String, required: true },
  purpose: { type: String, enum: ['verify-email', 'enable-2fa', 'login-2fa', 'reset-password'], required: true },
  expires_at: { type: Date, required: true },
  used: { type: Boolean, default: false }
}, { timestamps: true })

const messageSchema = new Schema({
  sender_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  receiver_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true },
  visibility: { type: String, enum: ['anonymous', 'public'], default: 'anonymous' },
  is_archived: { type: Boolean, default: false },
  is_deleted: { type: Boolean, default: false }
}, { timestamps: true })

const identityRequestSchema = new Schema({
  message_id: { type: Schema.Types.ObjectId, ref: 'Message', required: true, unique: true },
  receiver_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' }
}, { timestamps: true })

const conversationMessageSchema = new Schema({
  sender_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true },
  created_at: { type: Date, default: Date.now }
})

const conversationSchema = new Schema({
  message_id: { type: Schema.Types.ObjectId, ref: 'Message', required: true },
  user1_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  user2_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  messages: { type: [conversationMessageSchema], default: [] }
}, { timestamps: true })

module.exports = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Otp: mongoose.models.Otp || mongoose.model('Otp', otpSchema),
  Message: mongoose.models.Message || mongoose.model('Message', messageSchema),
  IdentityRequest: mongoose.models.IdentityRequest || mongoose.model('IdentityRequest', identityRequestSchema),
  Conversation: mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema)
}
