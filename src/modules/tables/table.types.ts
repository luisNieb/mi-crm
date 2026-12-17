import type {
  BusinessType,
  TableItemStatus,
  TableSessionStatus,
  TableStatus,
} from '@/src/generated/prisma'
import type { ColorVariant } from '@/src/types/catalog'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'
import type { LoyaltyProgramConfig } from '@/src/modules/loyalty/loyalty.types'
import type { StoreTicketSettings } from '@/src/modules/tickets/ticket.types'
import type {
  ProductAddonOption,
  SelectedAddonSnapshot,
} from '@/src/lib/addons'

/** Mesa serializada para la tarjeta de configuración de salón. */
export interface StoreTableSetupItem {
  id: string
  name: string
  capacity: number
  status: TableStatus
  sortOrder: number
  hasOpenSession: boolean
}

export interface TableSessionItemDTO {
  id: string
  productId: string
  variantId: string | null
  productName: string
  variantLabel: string | null
  quantity: number
  paidQuantity: number
  unitPrice: number
  selectedAddons: SelectedAddonSnapshot[]
  addonsTotal: number
  roundNumber: number
  notes: string | null
  status: TableItemStatus
  createdAt: string
}

export interface TableSessionDTO {
  id: string
  storeId: string
  tableId: string
  guestName: string | null
  guestsCount: number
  status: TableSessionStatus
  notes: string | null
  openedByName: string | null
  openedAt: string
  closedAt: string | null
  items: TableSessionItemDTO[]
  total: number
}

export interface TableBoardTable {
  id: string
  name: string
  capacity: number
  status: TableStatus
  sortOrder: number
  session: TableSessionDTO | null
}

export interface TableProduct {
  id: string
  name: string
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string | null
  trackStock: boolean
  variants: ColorVariant[]
  addons?: ProductAddonOption[]
}

export interface TableBoardLabels {
  opt1: string
  opt2: string
  retailLabel: string
  wholesaleLabel: string
}

export interface TableBoardCoupon {
  code: string
  discountType: 'PERCENT' | 'FIXED'
  value: number
  minOrderAmount: number | null
  expiresAt: string | null
  maxUses: number | null
  usedCount: number
  active: boolean
}

export interface TablesBoardData {
  storeName: string
  primaryColor: string
  businessType: BusinessType
  whatsappNumber: string | null
  trackStock: boolean
  hasOpenCashShift: boolean
  loyalty: LoyaltyProgramConfig
  ticketSettings: StoreTicketSettings
  labels: TableBoardLabels
  coupons: TableBoardCoupon[]
  tables: TableBoardTable[]
  products: TableProduct[]
}

export interface CreateStoreTableInput {
  name: string
  capacity: number
}

export interface UpdateStoreTableInput {
  name: string
  capacity: number
  status: TableStatus
}

export interface OpenTableSessionInput {
  tableId: string
  guestName?: string | null
  guestsCount?: number
  notes?: string | null
}

export interface TableSessionAddItemInput {
  productId: string
  color?: string | null
  size?: string | null
  quantity: number
  notes?: string | null
  selectedAddons?: Array<{ id: string }>
}

export interface AddItemsToTableSessionInput {
  sessionId: string
  items: TableSessionAddItemInput[]
}

export interface MarkTableRoundServedInput {
  sessionId: string
  roundNumber: number
}

export interface CancelTableItemInput {
  itemId: string
  reason?: string | null
}

export interface TablePendingRoundItem {
  id: string
  productId: string
  productName: string
  variantLabel: string | null
  quantity: number
  unitPrice: number
  selectedAddons: SelectedAddonSnapshot[]
  addonsTotal: number
  notes: string | null
  createdAt: string
}

export interface TablePendingRound {
  sessionId: string
  tableId: string
  tableName: string
  guestName: string | null
  openedByName: string | null
  openedAt: string
  roundNumber: number
  sentAt: string
  items: TablePendingRoundItem[]
  total: number
}

export type TableMutationResult =
  | { success: true; table: StoreTableSetupItem }
  | { error: string }

export type BulkCreateTablesResult =
  | { success: true; tables: StoreTableSetupItem[] }
  | { error: string }

export type DeleteTableResult = { success: true } | { error: string }

export type OpenTableSessionResult =
  | { success: true; session: TableSessionDTO; tableStatus: TableStatus }
  | { error: string }

export type AddTableItemsResult =
  | {
      success: true
      session: TableSessionDTO
      tableId: string
      roundNumber: number
    }
  | { error: string }

export type MarkTableRoundServedResult =
  | {
      success: true
      sessionId: string
      roundNumber: number
      servedCount: number
    }
  | { error: string }

export type RequestTableBillResult =
  | {
      success: true
      session: TableSessionDTO
      tableStatus: TableStatus
    }
  | { error: string }

export type CancelTableItemResult =
  | {
      success: true
      session: TableSessionDTO
      tableId: string
    }
  | { error: string }

export interface CheckoutTableSessionInput {
  sessionId: string
  mode: 'FULL' | 'SPLIT_ITEMS'
  paymentMethod: PaymentMethod
  couponCode?: string | null
  tipAmount?: number
  splitItems?: Array<{ itemId: string; quantityToPay: number }>
  customerId?: string | null
  customerName?: string | null
  redeemReward?: boolean
  notes?: string | null
  cashReceived?: number | null
  changeGiven?: number | null
}

export interface MoveTableSessionInput {
  sessionId: string
  targetTableId: string
}

export interface CancelTableAccountInput {
  tableId: string
}

export type CancelTableAccountResult =
  | {
      success: true
      tableId: string
      tableStatus: TableStatus
      cancelledItems: number
      releasedEmptyAccount: boolean
    }
  | { error: string }

export interface TableCheckoutReceiptItem {
  productName: string
  color: string
  size: string
  quantity: number
  unitPrice: number
  selectedAddons?: SelectedAddonSnapshot[]
  addonsTotal?: number
}

export interface TableCheckoutReceiptData {
  id: string
  folio: number
  customerName: string
  customerPhone: string | null
  status: 'COMPLETED'
  source: 'POS'
  paymentMethod: PaymentMethod
  cashReceived: number | null
  changeGiven: number | null
  isWholesale: boolean
  totalAmount: number
  couponCode: string | null
  discountAmount: number
  tipAmount: number
  tableSessionId: string
  tableName: string
  notes: string | null
  confirmedAt: string
  createdAt: string
  items: TableCheckoutReceiptItem[]
}

export type CheckoutTableSessionResult =
  | {
      success: true
      receipt: TableCheckoutReceiptData
      session: TableSessionDTO | null
      sessionClosed: boolean
      tableId: string
      tableStatus: TableStatus
      remainingBalance: number
    }
  | { error: string }

export type MoveTableSessionResult =
  | {
      success: true
      session: TableSessionDTO
      sourceTableId: string
      targetTableId: string
      targetTableName: string
      targetTableStatus: TableStatus
    }
  | { error: string }
