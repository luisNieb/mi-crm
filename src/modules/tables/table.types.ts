import type {
  TableItemStatus,
  TableSessionStatus,
  TableStatus,
} from '@/src/generated/prisma'
import type { ColorVariant } from '@/src/types/catalog'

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
  unitPrice: number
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
  processedImage: string
  variants: ColorVariant[]
}

export interface TableBoardLabels {
  opt1: string
  opt2: string
  retailLabel: string
  wholesaleLabel: string
}

export interface TablesBoardData {
  storeName: string
  primaryColor: string
  trackStock: boolean
  labels: TableBoardLabels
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
