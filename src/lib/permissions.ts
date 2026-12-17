export const PERMISSIONS = [
  {
    id: 'dashboard',
    label: 'Dashboard financiero',
    description: 'Balance y resumen financiero',
    route: '/dashboard',
  },
  {
    id: 'pos',
    label: 'Vender (mostrador)',
    description: 'Punto de venta',
    route: '/vender',
  },
  {
    id: 'orders',
    label: 'Pedidos y comandas',
    description: 'Pedidos, comandas y entregas',
    route: '/pedidos',
  },
  {
    id: 'tables',
    label: 'Mesas',
    description: 'Cuentas y comandas de mesa',
    route: '/mesas',
  },
  {
    id: 'products',
    label: 'Productos e inventario',
    description: 'Productos, insumos y stock',
    route: '/inventario',
  },
  {
    id: 'sales',
    label: 'Ventas y reportes',
    description: 'Historial de ventas y exportación',
    route: '/ventas',
  },
  {
    id: 'cash',
    label: 'Caja',
    description: 'Turnos, movimientos y gastos',
    route: '/caja',
  },
  {
    id: 'settings',
    label: 'Configuración',
    description: 'Ajustes de la tienda (solo propietario)',
    route: '/configuracion',
  },
] as const

export type AppPermission = (typeof PERMISSIONS)[number]['id']

export const APP_PERMISSION_IDS = PERMISSIONS.map(
  (permission) => permission.id
) as [AppPermission, ...AppPermission[]]

export const DEFAULT_COLLABORATOR_PERMISSIONS: AppPermission[] = [
  'pos',
  'orders',
  'tables',
  'products',
]

export const GRANTABLE_COLLABORATOR_PERMISSIONS = PERMISSIONS.filter(
  (permission) => permission.id !== 'settings'
)

export const PERMISSION_LABELS = Object.fromEntries(
  PERMISSIONS.map((permission) => [permission.id, permission.label])
) as Record<AppPermission, string>

export interface PermissionSession {
  role?: string | null
  storeRole?: string | null
  permissions?: readonly string[] | null
}

function isFullAccessSession(session: PermissionSession | null | undefined): boolean {
  return (
    session?.role === 'SUPERADMIN' ||
    session?.storeRole === 'OWNER'
  )
}

/**
 * OWNER y usuarios con User.role === 'SUPERADMIN' tienen acceso completo.
 * 'settings' es siempre exclusivo del propietario.
 */
export function hasPermission(
  session: PermissionSession | null | undefined,
  permission: AppPermission
): boolean {
  if (!session) return false
  if (isFullAccessSession(session)) return true
  if (permission === 'settings') return false
  return Boolean(session.permissions?.includes(permission))
}

export function hasAnyPermission(
  session: PermissionSession | null | undefined,
  permissions: readonly AppPermission[]
): boolean {
  return permissions.some((permission) => hasPermission(session, permission))
}

export function normalizePermissions(value: unknown): AppPermission[] {
  if (!Array.isArray(value)) return []
  const allowed = new Set<string>(
    GRANTABLE_COLLABORATOR_PERMISSIONS.map((permission) => permission.id)
  )
  const result: AppPermission[] = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    if (!allowed.has(entry)) continue
    if (result.includes(entry as AppPermission)) continue
    result.push(entry as AppPermission)
  }
  return result
}

/**
 * Devuelve la primera sección accesible para redirigir tras login o cuando un
 * colaborador intenta abrir una sección para la que no tiene permiso.
 */
export function getDefaultRouteForSession(
  session: PermissionSession | null | undefined
): string {
  if (!session) return '/login'
  if (hasPermission(session, 'dashboard')) return '/dashboard'
  if (hasPermission(session, 'pos')) return '/vender'
  if (hasPermission(session, 'orders')) return '/pedidos'
  if (hasPermission(session, 'tables')) return '/mesas'
  if (hasPermission(session, 'products')) return '/inventario'
  if (hasPermission(session, 'sales')) return '/ventas'
  if (hasPermission(session, 'cash')) return '/caja'
  if (hasPermission(session, 'settings')) return '/configuracion'
  return '/login'
}
