import { Request, Response } from 'express'
import User from '../models/User'
import Role, { IRole } from '../models/Role'
import { hashPassword } from '../utils/authCrypto'
import { toActorSnapshot } from '../middleware/auth'

function normalizeUsername(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
}

async function isLastActiveSuperAdmin(userIdToExclude: string): Promise<boolean> {
  const adminRoles = await Role.find({ esAdminTotal: true }).select('_id').lean()
  if (adminRoles.length === 0) return false
  const adminRoleIds = adminRoles.map((r) => r._id)

  const otherActiveAdmins = await User.countDocuments({
    _id: { $ne: userIdToExclude },
    role: { $in: adminRoleIds },
    activo: true,
  })

  return otherActiveAdmins === 0
}

export const getUsers = async (_req: Request, res: Response): Promise<void> => {
  try {
    const users = await User.find()
      .populate('role', 'nombre slug esAdminTotal permisos')
      .sort({ nombre: 1 })
      .lean()
    res.status(200).json(users)
  } catch (error) {
    console.error('Error fetching users:', error)
    res.status(500).json({ message: 'Error obteniendo usuarios.' })
  }
}

export const createUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const nombre = String(req.body?.nombre || '').trim()
    const username = normalizeUsername(req.body?.username)
    const password = String(req.body?.password || '')
    const roleId = String(req.body?.roleId || '').trim()
    const activo = req.body?.activo !== undefined ? Boolean(req.body.activo) : true

    if (!nombre) {
      res.status(400).json({ message: 'El nombre del usuario es obligatorio.' })
      return
    }
    if (!username || username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      res.status(400).json({
        message: 'El usuario debe tener al menos 3 caracteres (letras, números, punto o guion).',
      })
      return
    }
    if (!password || password.length < 6) {
      res.status(400).json({ message: 'La contraseña debe tener al menos 6 caracteres.' })
      return
    }
    if (!roleId) {
      res.status(400).json({ message: 'Debes seleccionar un perfil para el usuario.' })
      return
    }

    const roleExists = await Role.findById(roleId)
    if (!roleExists) {
      res.status(400).json({ message: 'El perfil seleccionado no existe.' })
      return
    }

    const existingUser = await User.findOne({ username })
    if (existingUser) {
      res.status(400).json({ message: `El nombre de usuario "${username}" ya está en uso.` })
      return
    }

    const passwordHash = await hashPassword(password)
    const created = await User.create({
      nombre,
      username,
      passwordHash,
      role: roleExists._id,
      activo,
      creadoPor: toActorSnapshot(req.user),
    })

    const populated = await User.findById(created._id)
      .populate('role', 'nombre slug esAdminTotal permisos')
      .lean()

    res.status(201).json({
      message: 'Usuario creado correctamente.',
      user: populated,
    })
  } catch (error) {
    console.error('Error creating user:', error)
    res.status(500).json({ message: 'Error creando el usuario.' })
  }
}

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params
    const existing = await User.findById(id).populate('role')
    if (!existing) {
      res.status(404).json({ message: 'Usuario no encontrado.' })
      return
    }

    const currentRole = existing.role as unknown as IRole | null
    const isSelf = req.user?.id === String(existing._id)

    if (req.body?.activo !== undefined) {
      const nextActivo = Boolean(req.body.activo)
      if (isSelf && !nextActivo) {
        res.status(400).json({ message: 'No puedes desactivar tu propia cuenta.' })
        return
      }
      if (!nextActivo && currentRole?.esAdminTotal) {
        const lastAdmin = await isLastActiveSuperAdmin(String(existing._id))
        if (lastAdmin) {
          res.status(400).json({
            message: 'No puedes desactivar al único administrador activo del sistema.',
          })
          return
        }
      }
      existing.activo = nextActivo
    }

    if (req.body?.nombre !== undefined) {
      const nombre = String(req.body.nombre).trim()
      if (!nombre) {
        res.status(400).json({ message: 'El nombre no puede estar vacío.' })
        return
      }
      existing.nombre = nombre
    }

    if (req.body?.username !== undefined) {
      const username = normalizeUsername(req.body.username)
      if (!username || username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
        res.status(400).json({
          message: 'El usuario debe tener al menos 3 caracteres válidos (letras, números, . _ -).',
        })
        return
      }
      if (username !== existing.username) {
        const duplicate = await User.findOne({ username, _id: { $ne: existing._id } })
        if (duplicate) {
          res.status(400).json({ message: `El usuario "${username}" ya existe.` })
          return
        }
        existing.username = username
      }
    }

    if (req.body?.roleId !== undefined) {
      const nextRole = await Role.findById(req.body.roleId)
      if (!nextRole) {
        res.status(400).json({ message: 'El perfil seleccionado no existe.' })
        return
      }

      if (currentRole?.esAdminTotal && !nextRole.esAdminTotal) {
        const lastAdmin = await isLastActiveSuperAdmin(String(existing._id))
        if (lastAdmin) {
          res.status(400).json({
            message:
              'No puedes cambiar el perfil del único administrador activo del sistema.',
          })
          return
        }
      }

      existing.role = nextRole._id
    }

    await existing.save()

    const populated = await User.findById(existing._id)
      .populate('role', 'nombre slug esAdminTotal permisos')
      .lean()

    res.status(200).json({
      message: 'Usuario actualizado correctamente.',
      user: populated,
    })
  } catch (error) {
    console.error('Error updating user:', error)
    res.status(500).json({ message: 'Error actualizando el usuario.' })
  }
}

export const resetUserPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params
    const newPassword = String(req.body?.password || '')

    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ message: 'La contraseña debe tener al menos 6 caracteres.' })
      return
    }

    const user = await User.findById(id).select('+passwordHash')
    if (!user) {
      res.status(404).json({ message: 'Usuario no encontrado.' })
      return
    }

    user.passwordHash = await hashPassword(newPassword)
    await user.save()

    res.status(200).json({ message: 'Contraseña restablecida correctamente.' })
  } catch (error) {
    console.error('Error resetting user password:', error)
    res.status(500).json({ message: 'Error restableciendo la contraseña.' })
  }
}
