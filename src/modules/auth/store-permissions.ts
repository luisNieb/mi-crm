import { redirect } from 'next/navigation'
import type { StoreRole } from '@/src/generated/prisma'
import {
  getDefaultRouteForSession,
  hasAnyPermission,
  hasPermission,
  type AppPermission,
  type PermissionSession,
} from '@/src/lib/permissions'

export type EffectiveStoreRole = StoreRole
export type StorePermission =
  | 'manageSettings'
  | 'manageCatalog'
  | 'exportSales'
  | 'operatePos'
  | 'manage_settings'
  | 'manage_catalog'
  | 'export_sales'
  | 'operate_pos'
  | AppPermission

export type PermissionSubject = PermissionSession & {
  storeRole?: StoreRole | null
  role?: string | null
  permissions?: readonly string[] | null
}

export type PermissionSubjectInput =
  | EffectiveStoreRole
  | PermissionSubject
  | null
  | undefined

function resolveSession(
  subject: PermissionSubjectInput,
  permissions?: readonly string[] | null
): PermissionSession {
  if (typeof subject === 'string' || subject == null) {
    return { storeRole: subject as StoreRole | null, permissions: permissions ?? null }
  }
  return subject
}

function checkPermission(
  session: PermissionSession,
  permission: StorePermission
): boolean {
  switch (permission) {
    case 'manageSettings':
    case 'manage_settings':
    case 'settings':
      return hasPermission(session, 'settings')
    case 'manageCatalog':
    case 'manage_catalog':
    case 'products':
      return hasPermission(session, 'products')
    case 'exportSales':
    case 'export_sales':
    case 'sales':
      return hasPermission(session, 'sales')
    case 'operatePos':
    case 'operate_pos':
      return hasAnyPermission(session, ['pos', 'orders', 'tables'])
    default:
      return hasPermission(session, permission)
  }
}

export function canManageSettings(
  subject: PermissionSubjectInput,
  permissions?: readonly string[] | null
): boolean {
  return checkPermission(resolveSession(subject, permissions), 'settings')
}

export function canManageCatalog(
  subject: PermissionSubjectInput,
  permissions?: readonly string[] | null
): boolean {
  return checkPermission(resolveSession(subject, permissions), 'products')
}

export function canExportSales(
  subject: PermissionSubjectInput,
  permissions?: readonly string[] | null
): boolean {
  return checkPermission(resolveSession(subject, permissions), 'sales')
}

export function canOperatePos(
  subject: PermissionSubjectInput,
  permissions?: readonly string[] | null
): boolean {
  return checkPermission(resolveSession(subject, permissions), 'operate_pos')
}

export function hasStorePermission(
  subject: PermissionSubjectInput,
  permission: StorePermission,
  permissions?: readonly string[] | null
): boolean {
  return checkPermission(resolveSession(subject, permissions), permission)
}

function getPermissionErrorMessage(permission: StorePermission): string {
  switch (permission) {
    case 'manageSettings':
    case 'manage_settings':
    case 'settings':
      return 'Solo el propietario puede administrar la configuración.'
    case 'manageCatalog':
    case 'manage_catalog':
    case 'products':
      return 'No tienes permiso para modificar productos o inventario.'
    case 'exportSales':
    case 'export_sales':
    case 'sales':
      return 'No tienes permiso para consultar ventas o reportes.'
    case 'operatePos':
    case 'operate_pos':
      return 'No tienes permisos para operar esta sección.'
    case 'dashboard':
      return 'No tienes permiso para ver el dashboard financiero.'
    case 'pos':
      return 'No tienes permiso para operar el punto de venta.'
    case 'orders':
      return 'No tienes permiso para gestionar pedidos y comandas.'
    case 'tables':
      return 'No tienes permiso para operar las mesas.'
    case 'cash':
      return 'No tienes permiso para administrar la caja.'
  }
}

/**
 * Guard para Server Actions: lanza un error claro cuando falta el permiso.
 */
export function assertStorePermission(
  subject: PermissionSubjectInput,
  permission: StorePermission,
  permissions?: readonly string[] | null
): void {
  if (!hasStorePermission(subject, permission, permissions)) {
    throw new Error(getPermissionErrorMessage(permission))
  }
}

export function assertAnyStorePermission(
  subject: PermissionSubjectInput,
  permissions: readonly AppPermission[]
): void {
  const session = resolveSession(subject)
  if (!hasAnyPermission(session, permissions)) {
    throw new Error('No tienes permisos para realizar esta acción.')
  }
}

/**
 * Guard para páginas protegidas: redirige a la primera sección permitida
 * (o /login) sin permiso.
 */
export function guardStorePage(
  subject: PermissionSubjectInput,
  permission: StorePermission,
  redirectTo?: string
): void {
  const session = resolveSession(subject)
  if (!checkPermission(session, permission)) {
    redirect(redirectTo ?? getDefaultRouteForSession(session))
  }
}

export function guardStorePageAny(
  subject: PermissionSubjectInput,
  permissions: readonly AppPermission[],
  redirectTo?: string
): void {
  const session = resolveSession(subject)
  if (!hasAnyPermission(session, permissions)) {
    redirect(redirectTo ?? getDefaultRouteForSession(session))
  }
}
