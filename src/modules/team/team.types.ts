import type { AppPermission } from '@/src/lib/permissions'

export interface StoreStaffItem {
  id: string
  name: string
  username: string
  active: boolean
  permissions: AppPermission[]
  createdAt: string
}

/** Alias de compatibilidad para componentes existentes. */
export type TeamMemberItem = StoreStaffItem
