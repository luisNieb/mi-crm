export interface StoreStaffItem {
  id: string
  name: string
  username: string
  active: boolean
  createdAt: string
}

/** Alias de compatibilidad para componentes existentes. */
export type TeamMemberItem = StoreStaffItem
