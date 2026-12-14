import { redirect } from 'next/navigation'
import type { StoreRole } from '@/src/generated/prisma'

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

export function canManageSettings(
  role: EffectiveStoreRole | null | undefined
): boolean {
  return role === 'OWNER'
}

export function canManageCatalog(
  role: EffectiveStoreRole | null | undefined
): boolean {
  return role === 'OWNER'
}

export function canExportSales(
  role: EffectiveStoreRole | null | undefined
): boolean {
  return role === 'OWNER'
}

export function canOperatePos(
  role: EffectiveStoreRole | null | undefined
): boolean {
  return role === 'OWNER' || role === 'STAFF'
}

export function hasStorePermission(
  role: EffectiveStoreRole | null | undefined,
  permission: StorePermission
): boolean {
  switch (permission) {
    case 'manageSettings':
    case 'manage_settings':
      return canManageSettings(role)
    case 'manageCatalog':
    case 'manage_catalog':
      return canManageCatalog(role)
    case 'exportSales':
    case 'export_sales':
      return canExportSales(role)
    case 'operatePos':
    case 'operate_pos':
      return canOperatePos(role)
    default:
      return false
  }
}

function getPermissionErrorMessage(permission: StorePermission): string {
  switch (permission) {
    case 'manageSettings':
    case 'manage_settings':
      return 'Solo el propietario puede administrar la configuración.'
    case 'manageCatalog':
    case 'manage_catalog':
      return 'Solo el propietario puede modificar el catálogo o inventario.'
    case 'exportSales':
    case 'export_sales':
      return 'Solo el propietario puede exportar reportes de ventas.'
    case 'operatePos':
    case 'operate_pos':
      return 'No tienes permisos para operar el punto de venta.'
  }
}

/**
 * Guard para Server Actions: lanza un error claro cuando falta el permiso.
 */
export function assertStorePermission(
  role: EffectiveStoreRole | null | undefined,
  permission: StorePermission
): void {
  if (!hasStorePermission(role, permission)) {
    throw new Error(getPermissionErrorMessage(permission))
  }
}

/**
 * Guard para páginas protegidas: redirige a /vender (o /login) sin permiso.
 */
export function guardStorePage(
  role: EffectiveStoreRole | null | undefined,
  permission: StorePermission,
  redirectTo = '/vender'
): void {
  if (!hasStorePermission(role, permission)) {
    redirect(redirectTo)
  }
}
