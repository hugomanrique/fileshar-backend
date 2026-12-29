import express, { Router } from 'express'
import {
  getLoyaltyPlans,
  getLoyaltyRedemptions,
  getClientRedemptionStatus,
  createLoyaltyPlan,
  updateLoyaltyPlan,
  deleteLoyaltyPlan,
  redeemLoyaltyPlan,
} from '../controllers/loyaltyPlanController'
import { authenticate, requireAnyPermission, requirePermission } from '../middleware/auth'
import { PERMISSIONS } from '../config/permissions'

const router: Router = express.Router()

router.get(
  '/loyalty-plans',
  authenticate,
  requireAnyPermission(PERMISSIONS.LOYALTY_VIEW, PERMISSIONS.FILES_UPLOAD),
  getLoyaltyPlans,
)
router.get(
  '/loyalty-plans/redemptions',
  authenticate,
  requirePermission(PERMISSIONS.LOYALTY_VIEW),
  getLoyaltyRedemptions,
)
router.get(
  '/loyalty-plans/client-status/:clientId',
  authenticate,
  requireAnyPermission(PERMISSIONS.LOYALTY_VIEW, PERMISSIONS.FILES_UPLOAD),
  getClientRedemptionStatus,
)
router.post(
  '/loyalty-plans',
  authenticate,
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  createLoyaltyPlan,
)
router.patch(
  '/loyalty-plans/:id',
  authenticate,
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  updateLoyaltyPlan,
)
router.delete(
  '/loyalty-plans/:id',
  authenticate,
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  deleteLoyaltyPlan,
)
router.post(
  '/loyalty-plans/:id/redeem',
  authenticate,
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  redeemLoyaltyPlan,
)

export default router
