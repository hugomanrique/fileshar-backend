import express from 'express'
import { getDashboardStats } from '../controllers/dashboardController'
import { authenticate, requirePermission } from '../middleware/auth'
import { PERMISSIONS } from '../config/permissions'

const router = express.Router()

router.get(
  '/dashboard/stats',
  authenticate,
  requirePermission(PERMISSIONS.STATS_VIEW),
  getDashboardStats,
)

export default router
