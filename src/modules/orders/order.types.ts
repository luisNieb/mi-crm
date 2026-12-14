import type { EditableOrder } from './conponents/OrderEditModal'

/** Contrato serializado que comparten /ventas y /pedidos. */
export interface SerializedOrder extends EditableOrder {
  status: 'PENDING' | 'PREPARING' | 'COMPLETED' | 'CANCELLED'
  source?: 'CATALOG' | 'POS'
  createdAt: string
  confirmedAt: string | null
  /** Momento del último cambio (incluye la cancelación). */
  updatedAt?: string
  customerStats?: {
    totalOrders: number
    totalSpent: number
  } | null
}
