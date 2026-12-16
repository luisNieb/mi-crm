import type { EditableOrder } from './conponents/OrderEditModal'
import type { PaymentMethod } from './payment-method'

/** Contrato serializado que comparten /ventas y /pedidos. */
export interface SerializedOrder extends EditableOrder {
  status: 'PENDING' | 'PREPARING' | 'COMPLETED' | 'CANCELLED'
  source?: 'CATALOG' | 'POS'
  paymentMethod?: PaymentMethod
  cashReceived?: number | null
  changeGiven?: number | null
  couponCode?: string | null
  discountAmount?: number
  fulfillmentType?: 'PICKUP' | 'DELIVERY'
  deliveryRecipient?: string | null
  deliveryPhone?: string | null
  deliveryStreet?: string | null
  deliveryCity?: string | null
  deliveryReferences?: string | null
  deliveryFee?: number
  tableSessionId?: string | null
  tableName?: string | null
  tipAmount?: number
  createdAt: string
  confirmedAt: string | null
  /** Momento del último cambio (incluye la cancelación). */
  updatedAt?: string
  customerStats?: {
    totalOrders: number
    totalSpent: number
  } | null
}
