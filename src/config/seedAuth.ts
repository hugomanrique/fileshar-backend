import Role from '../models/Role'
import User from '../models/User'
import { ALL_PERMISSION_KEYS, PERMISSIONS, PermissionKey } from './permissions'
import { hashPassword } from '../utils/authCrypto'

interface DefaultRoleSeed {
  nombre: string
  slug: string
  descripcion: string
  esAdminTotal: boolean
  permisos: PermissionKey[]
}

const DEFAULT_ROLES: DefaultRoleSeed[] = [
  {
    nombre: 'Administrador',
    slug: 'admin',
    descripcion: 'Acceso total al sistema, estadísticas, usuarios y configuración de perfiles.',
    esAdminTotal: true,
    permisos: ALL_PERMISSION_KEYS,
  },
  {
    nombre: 'Recepción y Caja',
    slug: 'recepcion',
    descripcion: 'Atención al cliente, subida de archivos, creación de órdenes, cobros y entregas.',
    esAdminTotal: false,
    permisos: [
      PERMISSIONS.FILES_UPLOAD,
      PERMISSIONS.FILES_VIEW,
      PERMISSIONS.FILES_UPDATE_STATUS,
      PERMISSIONS.FILES_UPDATE_PAYMENT,
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.ORDERS_CREATE,
      PERMISSIONS.ORDERS_EDIT,
      PERMISSIONS.ORDERS_UPDATE_STATUS,
      PERMISSIONS.CLIENTS_VIEW,
      PERMISSIONS.CLIENTS_EDIT,
      PERMISSIONS.LOYALTY_VIEW,
    ],
  },
  {
    nombre: 'Operario de Impresión',
    slug: 'impresion',
    descripcion: 'Consulta, descarga de archivos de impresión y actualización de estado en máquinas.',
    esAdminTotal: false,
    permisos: [PERMISSIONS.FILES_VIEW, PERMISSIONS.FILES_UPDATE_STATUS],
  },
  {
    nombre: 'Diseño y Producción',
    slug: 'produccion',
    descripcion: 'Seguimiento de órdenes de producción, referencias visuales, notas y estados.',
    esAdminTotal: false,
    permisos: [
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.ORDERS_EDIT,
      PERMISSIONS.ORDERS_UPDATE_STATUS,
    ],
  },
]

export async function seedAuthDefaults(): Promise<void> {
  try {
    let adminRole = await Role.findOne({ esAdminTotal: true })

    if (!adminRole) {
      for (const roleData of DEFAULT_ROLES) {
        const existing = await Role.findOne({ slug: roleData.slug })
        if (!existing) {
          const created = await Role.create(roleData)
          if (created.esAdminTotal) {
            adminRole = created
          }
        } else if (existing.esAdminTotal) {
          adminRole = existing
        }
      }
    }

    if (adminRole) {
      // Asegurar que el perfil Administrador total siempre tenga el catálogo completo de permisos
      if (adminRole.permisos.length !== ALL_PERMISSION_KEYS.length) {
        adminRole.permisos = ALL_PERMISSION_KEYS
        await adminRole.save()
      }
    } else {
      adminRole = await Role.create(DEFAULT_ROLES[0])
    }

    const usersCount = await User.countDocuments()
    if (usersCount === 0) {
      const initUsername = (process.env.ADMIN_INIT_USERNAME || 'admin').trim().toLowerCase()
      const initPassword = process.env.ADMIN_INIT_PASSWORD || 'admin123'
      const initName = (process.env.ADMIN_INIT_NAME || 'Administrador').trim()

      const passwordHash = await hashPassword(initPassword)
      await User.create({
        nombre: initName,
        username: initUsername,
        passwordHash,
        role: adminRole._id,
        activo: true,
      })

      console.log(
        `[Auth Seed] Usuario administrador inicial creado: "${initUsername}" (cambia la contraseña tras el primer ingreso).`,
      )
    }
  } catch (error) {
    console.error('Error ejecutando seedAuthDefaults:', error)
  }
}
