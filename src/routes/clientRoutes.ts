import express, { Router } from 'express'
import { searchClients, updateClient, unifyClients } from '../controllers/clientController'
import { authenticate, requireAnyPermission, requirePermission } from '../middleware/auth'
import { PERMISSIONS } from '../config/permissions'

const router: Router = express.Router()

router.get(
  '/clients',
  authenticate,
  requireAnyPermission(
    PERMISSIONS.CLIENTS_VIEW,
    PERMISSIONS.FILES_UPLOAD,
    PERMISSIONS.ORDERS_CREATE,
  ),
  searchClients,
)
router.patch('/clients/:id', authenticate, requirePermission(PERMISSIONS.CLIENTS_EDIT), updateClient)
router.post(
  '/clients/unify',
  authenticate,
  requirePermission(PERMISSIONS.CLIENTS_UNIFY),
  unifyClients,
)

export default router
