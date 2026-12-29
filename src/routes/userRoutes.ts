import express, { Router } from 'express'
import {
  createUser,
  getUsers,
  resetUserPassword,
  updateUser,
} from '../controllers/userController'
import {
  createRole,
  deleteRole,
  getPermissionCatalog,
  getRoles,
  updateRole,
} from '../controllers/roleController'
import { authenticate, requireAnyPermission, requirePermission } from '../middleware/auth'
import { PERMISSIONS } from '../config/permissions'

const router: Router = express.Router()

// Usuarios
router.get('/users', authenticate, requirePermission(PERMISSIONS.USERS_MANAGE), getUsers)
router.post('/users', authenticate, requirePermission(PERMISSIONS.USERS_MANAGE), createUser)
router.patch('/users/:id', authenticate, requirePermission(PERMISSIONS.USERS_MANAGE), updateUser)
router.patch(
  '/users/:id/password',
  authenticate,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  resetUserPassword,
)

// Perfiles dinámicos (lectura permitida también para quien gestiona usuarios al asignarles perfil)
router.get(
  '/roles/permissions',
  authenticate,
  requireAnyPermission(PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_MANAGE),
  getPermissionCatalog,
)
router.get(
  '/roles',
  authenticate,
  requireAnyPermission(PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_MANAGE),
  getRoles,
)
router.post('/roles', authenticate, requirePermission(PERMISSIONS.ROLES_MANAGE), createRole)
router.patch('/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLES_MANAGE), updateRole)
router.delete('/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLES_MANAGE), deleteRole)

export default router
