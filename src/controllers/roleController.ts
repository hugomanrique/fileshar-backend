import { Request, Response } from 'express'
import Role from '../models/Role'
import User from '../models/User'
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_GROUPS,
  sanitizePermissions,
} from '../config/permissions'

function slugifyRoleName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export const getPermissionCatalog = async (_req: Request, res: Response): Promise<void> => {
  res.status(200).json({
    groups: PERMISSION_GROUPS,
    allKeys: ALL_PERMISSION_KEYS,
  })
}

export const getRoles = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [roles, counts] = await Promise.all([
      Role.find().sort({ esAdminTotal: -1, nombre: 1 }).lean(),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    ])

    const countMap = new Map<string, number>()
    for (const item of counts) {
      if (item._id) countMap.set(String(item._id), item.count)
    }

    const enriched = roles.map((role) => ({
      ...role,
      permisos: role.esAdminTotal ? ALL_PERMISSION_KEYS : role.permisos || [],
      usersCount: countMap.get(String(role._id)) || 0,
    }))

    res.status(200).json(enriched)
  } catch (error) {
    console.error('Error fetching roles:', error)
    res.status(500).json({ message: 'Error obteniendo perfiles.' })
  }
}

export const createRole = async (req: Request, res: Response): Promise<void> => {
  try {
    const nombre = String(req.body?.nombre || '').trim()
    const descripcion = String(req.body?.descripcion || '').trim()
    const permisos = sanitizePermissions(req.body?.permisos)

    if (!nombre) {
      res.status(400).json({ message: 'El nombre del perfil es obligatorio.' })
      return
    }

    const slug = slugifyRoleName(nombre)
    if (!slug) {
      res.status(400).json({ message: 'El nombre del perfil no es válido.' })
      return
    }

    const existing = await Role.findOne({ $or: [{ slug }, { nombre }] })
    if (existing) {
      res.status(400).json({ message: `Ya existe un perfil con el nombre "${nombre}".` })
      return
    }

    const created = await Role.create({
      nombre,
      slug,
      descripcion,
      permisos,
      esAdminTotal: false,
    })

    res.status(201).json({
      message: 'Perfil creado correctamente.',
      role: {
        ...created.toObject(),
        usersCount: 0,
      },
    })
  } catch (error) {
    console.error('Error creating role:', error)
    res.status(500).json({ message: 'Error creando el perfil.' })
  }
}

export const updateRole = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params
    const role = await Role.findById(id)
    if (!role) {
      res.status(404).json({ message: 'Perfil no encontrado.' })
      return
    }

    if (req.body?.nombre !== undefined) {
      const nombre = String(req.body.nombre).trim()
      if (!nombre) {
        res.status(400).json({ message: 'El nombre del perfil no puede estar vacío.' })
        return
      }
      const nextSlug = role.esAdminTotal ? role.slug : slugifyRoleName(nombre)
      const duplicate = await Role.findOne({
        _id: { $ne: role._id },
        $or: [{ nombre }, { slug: nextSlug }],
      })
      if (duplicate) {
        res.status(400).json({ message: `Ya existe otro perfil llamado "${nombre}".` })
        return
      }
      role.nombre = nombre
      if (!role.esAdminTotal && nextSlug) {
        role.slug = nextSlug
      }
    }

    if (req.body?.descripcion !== undefined) {
      role.descripcion = String(req.body.descripcion).trim()
    }

    if (req.body?.permisos !== undefined) {
      if (role.esAdminTotal) {
        role.permisos = ALL_PERMISSION_KEYS
      } else {
        role.permisos = sanitizePermissions(req.body.permisos)
      }
    }

    await role.save()
    const usersCount = await User.countDocuments({ role: role._id })

    res.status(200).json({
      message: 'Perfil actualizado correctamente.',
      role: {
        ...role.toObject(),
        permisos: role.esAdminTotal ? ALL_PERMISSION_KEYS : role.permisos,
        usersCount,
      },
    })
  } catch (error) {
    console.error('Error updating role:', error)
    res.status(500).json({ message: 'Error actualizando el perfil.' })
  }
}

export const deleteRole = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params
    const role = await Role.findById(id)
    if (!role) {
      res.status(404).json({ message: 'Perfil no encontrado.' })
      return
    }

    if (role.esAdminTotal) {
      res.status(400).json({ message: 'El perfil Administrador principal no se puede eliminar.' })
      return
    }

    const assignedUsers = await User.countDocuments({ role: role._id })
    if (assignedUsers > 0) {
      res.status(400).json({
        message: `No se puede eliminar este perfil porque tiene ${assignedUsers} usuario(s) asignado(s). Reasígnalos primero.`,
      })
      return
    }

    await role.deleteOne()
    res.status(200).json({ message: 'Perfil eliminado correctamente.' })
  } catch (error) {
    console.error('Error deleting role:', error)
    res.status(500).json({ message: 'Error eliminando el perfil.' })
  }
}
