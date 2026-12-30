import express from 'express'
import Joi from 'joi'
import { ChatService } from '../services/ChatService'
import { authMiddleware } from '../middleware/auth'

const router = express.Router()
const chatService = new ChatService()

const schema = Joi.object({
  message: Joi.string().trim().min(1).max(2000).required(),
  session_key: Joi.number().integer().positive().allow(null).default(null),
  history: Joi.array().max(6).default([]).items(
    Joi.object({ role: Joi.string().valid('user', 'assistant').required(), content: Joi.string().max(8000).required() })),
})

router.post('/f1-expert', authMiddleware, async (req, res) => {
  const { error, value } = schema.validate(req.body)
  if (error) return res.status(400).json({ success: false, error: error.details[0].message })
  try {
    const response = await chatService.ask(req.user.userId, value.message, value.session_key, value.history)
    res.json({ success: true, data: { response } })
  } catch (err: any) {
    console.error('Chat error:', err.message)
    res.status(503).json({ success: false, error: 'The assistant is not available. Check that the AI service is running on port 8002, then ask again.' })
  }
})

export default router
