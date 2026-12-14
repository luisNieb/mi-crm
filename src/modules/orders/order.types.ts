import type { EditableOrder } from './conponents/OrderEditModal'

/** Contrato serializado que comparten /ventas y /pedidos. */
export interface SerializedOrder extends EditableOrder {
  status: 'PENDING' | 'PREPARING' | 'COMPLETED' | 'CANCELLED'
  source?: 'CATALOG' | 'POS'
  createdAt: string
  confirmedAt: string | null
  customerStats?: {
    totalOrders: number
    totalSpent: number
  } | null
}
