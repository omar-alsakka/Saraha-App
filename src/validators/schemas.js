const Joi = require('joi')

const register = Joi.object({
  username: Joi.string().alphanum().min(3).max(30).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required()
})

const login = Joi.object({ username: Joi.string().required(), password: Joi.string().required() })
const emailCode = Joi.object({ email: Joi.string().email().required(), code: Joi.string().length(6).required() })
const emailOnly = Joi.object({ email: Joi.string().email().required() })
const code = Joi.object({ code: Joi.string().length(6).required() })
const resetPassword = Joi.object({ email: Joi.string().email().required(), code: Joi.string().length(6).required(), password: Joi.string().min(8).required() })
const google = Joi.object({ idToken: Joi.string().required() })
const content = Joi.object({ content: Joi.string().trim().min(1).required() })
const sendMessage = Joi.object({ receiver_username: Joi.string().required(), content: Joi.string().trim().min(1).required(), visibility: Joi.string().valid('anonymous', 'public').default('anonymous') })
const profile = Joi.object({ username: Joi.string().alphanum().min(3).max(30) })

module.exports = { register, login, emailCode, emailOnly, code, resetPassword, google, content, sendMessage, profile }
