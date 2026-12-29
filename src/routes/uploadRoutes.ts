import express, { Router } from 'express'
import { handleUpload, getFiles, updateFile } from '../controllers/uploadController'
import { authenticate, requireAnyPermission, requirePermission } from '../middleware/auth'
import { PERMISSIONS } from '../config/permissions'

const router: Router = express.Router()

router.post('/upload', authenticate, requirePermission(PERMISSIONS.FILES_UPLOAD), handleUpload)
router.get('/files', authenticate, requirePermission(PERMISSIONS.FILES_VIEW), getFiles)
router.patch(
  '/files/:id',
  authenticate,
  requireAnyPermission(PERMISSIONS.FILES_UPDATE_STATUS, PERMISSIONS.FILES_UPDATE_PAYMENT),
  updateFile,
)

export default router
