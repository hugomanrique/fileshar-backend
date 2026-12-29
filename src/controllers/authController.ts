import { Request, Response } from 'express'
import User from '../models/User'
import { IRole } from '../models/Role'
import { ALL_PERMISSION_KEYS, PermissionKey } from '../config/permissions'
import { hashPassword, signJwt, verifyPassword } from '../utils/authCrypto'

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawUsername = String(req.body?.username || '').trim().toLowerCase()
    const rawPassword = String(req.body?.password || '')

    if (!rawUsername || !rawPassword) {
      res.status(400).json({ message: 'Ingresa usuario y contraseña.' })
      return
    }

    const userDoc = await User.findOne({ username: rawUsername })
      .select('+passwordHash')
      .populate('role')

    if (!userDoc) {
      res.status(401).json({ message: 'Usuario o contraseña incorrectos.' })
      return
    }

    const passwordOk = await verifyPassword(rawPassword, userDoc.passwordHash)
    if (!passwordOk) {
      res.status(401).json({ message: 'Usuario o contraseña incorrectos.' })
      return
    }

    if (!userDoc.activo) {
      res.status(403).json({
        message: 'Tu cuenta se encuentra desactivada. Contacta al administrador.',
      })
      return
    }

    const roleDoc = userDoc.role as unknown as IRole | null
    if (!roleDoc) {
      res.status(403).json({ message: 'El usuario no tiene un perfil válido asignado.' })
      return
    }

    userDoc.ultimoAcceso = new Date()
    await userDoc.save()

    const { token, expiresInSeconds } = signJwt(String(userDoc._id), userDoc.username)
    const permisos: PermissionKey[] = roleDoc.esAdminTotal
      ? ALL_PERMISSION_KEYS
      : (roleDoc.permisos || [])

    res.status(200).json({
      token,
      expiresInSeconds,
      user: {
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
        permisos,
      },
    })
  } catch (error) {
    console.error('Login error:', error)
    res.status(500).json({ message: 'Error interno al iniciar sesión.' })
  }
}

export const getMe = async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ message: 'No autenticado.' })
    return
  }
  res.status(200).json({ user: req.user })
}

export const changeOwnPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'No autenticado.' })
      return
    }

    const currentPassword = String(req.body?.currentPassword || '')
    const newPassword = String(req.body?.newPassword || '')

    if (!currentPassword || !newPassword) {
      res.status(400).json({ message: 'Debes ingresar la contraseña actual y la nueva.' })
      return
    }

    if (newPassword.length < 6) {
      res.status(400).json({ message: 'La nueva contraseña debe tener al menos 6 caracteres.' })
      return
    }

    const userDoc = await User.findById(req.user.id).select('+passwordHash')
    if (!userDoc) {
      res.status(404).json({ message: 'Usuario no encontrado.' })
      return
    }

    const validCurrent = await verifyPassword(currentPassword, userDoc.passwordHash)
    if (!validCurrent) {
      res.status(400).json({ message: 'La contraseña actual no es correcta.' })
      return
    }

    userDoc.passwordHash = await hashPassword(newPassword)
    await userDoc.save()

    res.status(200).json({ message: 'Contraseña actualizada correctamente.' })
  } catch (error) {
    console.error('Change own password error:', error)
    res.status(500).json({ message: 'Error actualizando la contraseña.' })
  }
}
