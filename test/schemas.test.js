const test = require('node:test')
const assert = require('node:assert/strict')
const schemas = require('../src/validators/schemas')
const { User, Otp, Message, IdentityRequest, Conversation } = require('../src/models')

test('registration requires username, valid email and password', () => {
  assert.equal(schemas.register.validate({ username: 'sara1', email: 'sara@example.com', password: 'password1' }).error, undefined)
  assert.ok(schemas.register.validate({ username: 's', email: 'bad', password: 'short' }).error)
})

test('message visibility is limited to anonymous and public', () => {
  assert.equal(schemas.sendMessage.validate({ receiver_username: 'sara', content: 'hello' }).value.visibility, 'anonymous')
  assert.ok(schemas.sendMessage.validate({ receiver_username: 'sara', content: 'hello', visibility: 'private' }).error)
})

test('identity request states include pending, accepted and rejected', () => {
  const statusPath = IdentityRequest.schema.path('status')
  assert.deepEqual(statusPath.enumValues, ['pending', 'accepted', 'rejected'])
})

test('models cover auth, messages, profiles and conversations', () => {
  assert.ok(User.schema.path('two_factor_enabled'))
  assert.ok(User.schema.path('failed_attempts'))
  assert.ok(User.schema.path('email_verified'))
  assert.ok(Otp.schema.path('expires_at'))
  assert.ok(Message.schema.path('is_archived'))
  assert.ok(Message.schema.path('is_deleted'))
  assert.ok(Conversation.schema.path('message_id'))
  assert.ok(Conversation.schema.path('messages'))
})
