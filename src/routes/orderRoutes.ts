import express, { Router } from 'express'
import {
  createOrder,
  getOrders,
  addOrderComment,
  updateProductTallas,
  updateProductPersonalizaciones,
  updateOrderStatus,
  updateProductImage,
  updateOrderVelocidad,
  lockOrder,
} from '../controllers/orderController'
import { authenticate, requirePermission } from '../middleware/auth'
import { PERMISSIONS } from '../config/permissions'

const router: Router = express.Router()

router.post('/orders', authenticate, requirePermission(PERMISSIONS.ORDERS_CREATE), createOrder)
router.get('/orders', authenticate, requirePermission(PERMISSIONS.ORDERS_VIEW), getOrders)
router.post(
  '/orders/:id/comments',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_EDIT),
  addOrderComment,
)
router.put(
  '/orders/:id/products/:productId/tallas',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_EDIT),
  updateProductTallas,
)
router.put(
  '/orders/:id/products/:productId/personalizaciones',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_EDIT),
  updateProductPersonalizaciones,
)
router.put(
  '/orders/:id/products/:productId/image',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_EDIT),
  updateProductImage,
)
router.put(
  '/orders/:id/status',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  updateOrderStatus,
)
router.put(
  '/orders/:id/velocidad',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_EDIT),
  updateOrderVelocidad,
)
router.put(
  '/orders/:id/lock',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_LOCK),
  lockOrder,
)

export default router
