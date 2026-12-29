import express, { Router } from 'express'
import { changeOwnPassword, getMe, login } from '../controllers/authController'
import { authenticate } from '../middleware/auth'

const router: Router = express.Router()

router.post('/auth/login', login)
router.get('/auth/me', authenticate, getMe)
router.post('/auth/change-password', authenticate, changeOwnPassword)

export default router
