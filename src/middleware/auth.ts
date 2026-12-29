import { NextFunction, Request, Response } from 'express'
import User from '../models/User'
import { IRole } from '../models/Role'
import { ALL_PERMISSION_KEYS, PermissionKey } from '../config/permissions'
import { verifyJwt } from '../utils/authCrypto'
import { IActorSnapshot } from '../models/Actor'

export interface AuthenticatedUser {
  id: string
  nombre: string
  username: string
  activo: boolean
  role: {
    id: string
    nombre: string
    slug: string
    esAdminTotal: boolean
  }
  permisos: PermissionKey[]
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

export function toActorSnapshot(user?: AuthenticatedUser): IActorSnapshot | undefined {
  if (!user) return undefined
  return {
    userId: user.id,
    nombre: user.nombre,
    username: user.username,
  }
}

export function userHasPermission(
  user: AuthenticatedUser | undefined,
  permission: PermissionKey,
): boolean {
  if (!user) return false
  if (user.role.esAdminTotal) return true
  return user.permisos.includes(permission)
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || ''
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ message: 'No autenticado. Inicia sesión nuevamente.' })
      return
    }

    const token = authHeader.slice(7).trim()
    if (!token) {
      res.status(401).json({ message: 'Token de sesión ausente.' })
      return
    }

    const payload = verifyJwt(token)
    if (!payload) {
      res.status(401).json({ message: 'La sesión expiró o es inválida.' })
      return
    }

    const userDoc = await User.findById(payload.sub).populate('role').lean()
    if (!userDoc || !userDoc.activo) {
      res.status(401).json({ message: 'Usuario inactivo o no encontrado.' })
      return
    }

    const roleDoc = userDoc.role as unknown as IRole | null
    if (!roleDoc) {
      res.status(403).json({ message: 'El usuario no tiene un perfil válido asignado.' })
      return
    }

    const effectivePermissions: PermissionKey[] = roleDoc.esAdminTotal
      ? ALL_PERMISSION_KEYS
      : (roleDoc.permisos || [])

    req.user = {
      id: String(userDoc._id),
      nombre: userDoc.nombre,
      username: userDoc.username,
      activo: userDoc.activo,
      role: {
        id: String(roleDoc._id),
        nombre: roleDoc.nombre,
        slug: roleDoc.slug,
        esAdminTotal: Boolean(roleDoc.esAdminTotal),
      },
      permisos: effectivePermissions,
    }

    next()
  } catch (error) {
    console.error('Error en middleware authenticate:', error)
    res.status(500).json({ message: 'Error verificando sesión.' })
  }
}

export function requirePermission(...requiredPermissions: PermissionKey[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'No autenticado.' })
      return
    }

    const allowed = requiredPermissions.every((perm) => userHasPermission(req.user, perm))
    if (!allowed) {
      res.status(403).json({ message: 'No tienes permisos para realizar esta acción.' })
      return
    }

    next()
  }
}

export function requireAnyPermission(...permissions: PermissionKey[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'No autenticado.' })
      return
    }

    const allowed = permissions.some((perm) => userHasPermission(req.user, perm))
    if (!allowed) {
      res.status(403).json({ message: 'No tienes permisos para acceder a este recurso.' })
      return
    }

    next()
  }
}
