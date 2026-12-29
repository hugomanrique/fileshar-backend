export const PERMISSIONS = {
  // Archivos de impresión
  FILES_UPLOAD: 'files.upload',
  FILES_VIEW: 'files.view',
  FILES_UPDATE_STATUS: 'files.update_status',
  FILES_UPDATE_PAYMENT: 'files.update_payment',

  // Órdenes de producción
  ORDERS_VIEW: 'orders.view',
  ORDERS_CREATE: 'orders.create',
  ORDERS_EDIT: 'orders.edit',
  ORDERS_UPDATE_STATUS: 'orders.update_status',
  ORDERS_LOCK: 'orders.lock',

  // Clientes
  CLIENTS_VIEW: 'clients.view',
  CLIENTS_EDIT: 'clients.edit',
  CLIENTS_UNIFY: 'clients.unify',

  // Fidelización
  LOYALTY_VIEW: 'loyalty.view',
  LOYALTY_MANAGE: 'loyalty.manage',

  // Estadísticas
  STATS_VIEW: 'stats.view',

  // Administración
  USERS_MANAGE: 'users.manage',
  ROLES_MANAGE: 'roles.manage',
} as const

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export interface PermissionDefinition {
  key: PermissionKey
  label: string
  description: string
  module: string
}

export interface PermissionGroup {
  module: string
  label: string
  permissions: PermissionDefinition[]
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    module: 'files',
    label: 'Archivos de Impresión',
    permissions: [
      {
        key: PERMISSIONS.FILES_UPLOAD,
        label: 'Subir archivos',
        description: 'Acceder a Subir Archivos y registrar trabajos de impresión',
        module: 'files',
      },
      {
        key: PERMISSIONS.FILES_VIEW,
        label: 'Ver y descargar archivos',
        description: 'Acceder a Descargar Archivos, consultar listado y descargar',
        module: 'files',
      },
      {
        key: PERMISSIONS.FILES_UPDATE_STATUS,
        label: 'Cambiar estado de impresión',
        description: 'Actualizar el estado de los trabajos (En proceso, Impreso, Entregado, Error)',
        module: 'files',
      },
      {
        key: PERMISSIONS.FILES_UPDATE_PAYMENT,
        label: 'Registrar pagos y montaje',
        description: 'Cambiar método de pago y valores de montaje en archivos',
        module: 'files',
      },
    ],
  },
  {
    module: 'orders',
    label: 'Órdenes de Producción',
    permissions: [
      {
        key: PERMISSIONS.ORDERS_VIEW,
        label: 'Ver tablero de órdenes',
        description: 'Consultar el tablero y el detalle de órdenes de producción',
        module: 'orders',
      },
      {
        key: PERMISSIONS.ORDERS_CREATE,
        label: 'Crear órdenes',
        description: 'Registrar nuevos pedidos de dotación, estampado o impresión 3D',
        module: 'orders',
      },
      {
        key: PERMISSIONS.ORDERS_EDIT,
        label: 'Editar y comentar órdenes',
        description: 'Modificar tallas, personalizaciones, imagen de diseño, velocidad y agregar notas',
        module: 'orders',
      },
      {
        key: PERMISSIONS.ORDERS_UPDATE_STATUS,
        label: 'Cambiar estado de orden',
        description: 'Avanzar o modificar la etapa del pedido en el pipeline de producción',
        module: 'orders',
      },
      {
        key: PERMISSIONS.ORDERS_LOCK,
        label: 'Bloquear pedidos',
        description: 'Bloquear pedidos para impedir cambios o anotaciones posteriores',
        module: 'orders',
      },
    ],
  },
  {
    module: 'clients',
    label: 'Clientes',
    permissions: [
      {
        key: PERMISSIONS.CLIENTS_VIEW,
        label: 'Ver directorio de clientes',
        description: 'Acceder al módulo completo de Clientes',
        module: 'clients',
      },
      {
        key: PERMISSIONS.CLIENTS_EDIT,
        label: 'Editar clientes',
        description: 'Actualizar datos de contacto e identificación de clientes',
        module: 'clients',
      },
      {
        key: PERMISSIONS.CLIENTS_UNIFY,
        label: 'Unificar clientes',
        description: 'Fusionar registros de clientes duplicados y sus puntos',
        module: 'clients',
      },
    ],
  },
  {
    module: 'loyalty',
    label: 'Fidelización',
    permissions: [
      {
        key: PERMISSIONS.LOYALTY_VIEW,
        label: 'Ver planes y redenciones',
        description: 'Acceder al módulo de Fidelización e historial de puntos redimidos',
        module: 'loyalty',
      },
      {
        key: PERMISSIONS.LOYALTY_MANAGE,
        label: 'Administrar planes',
        description: 'Crear, editar, eliminar y redimir manualmente planes de fidelización',
        module: 'loyalty',
      },
    ],
  },
  {
    module: 'stats',
    label: 'Estadísticas y Finanzas',
    permissions: [
      {
        key: PERMISSIONS.STATS_VIEW,
        label: 'Ver estadísticas financieras',
        description: 'Acceder al dashboard de ventas, ingresos, métodos de pago y métricas',
        module: 'stats',
      },
    ],
  },
  {
    module: 'admin',
    label: 'Administración del Sistema',
    permissions: [
      {
        key: PERMISSIONS.USERS_MANAGE,
        label: 'Gestionar usuarios',
        description: 'Crear, editar, activar/desactivar usuarios y restablecer contraseñas',
        module: 'admin',
      },
      {
        key: PERMISSIONS.ROLES_MANAGE,
        label: 'Gestionar perfiles dinámicos',
        description: 'Crear, editar y eliminar perfiles y configurar su matriz de permisos',
        module: 'admin',
      },
    ],
  },
]

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_GROUPS.flatMap((group) =>
  group.permissions.map((p) => p.key),
)

export function sanitizePermissions(perms: unknown): PermissionKey[] {
  if (!Array.isArray(perms)) return []
  const validSet = new Set<string>(ALL_PERMISSION_KEYS)
  const unique = new Set<PermissionKey>()
  for (const item of perms) {
    if (typeof item === 'string' && validSet.has(item)) {
      unique.add(item as PermissionKey)
    }
  }
  return Array.from(unique)
}
