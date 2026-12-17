export type CashPaymentMethod = 'CASH' | 'TRANSFER' | 'CARD'
export type CashShiftStatus = 'OPEN' | 'CLOSED'
export type CashMovementType = 'IN' | 'OUT'

export const OPEN_SHIFT_REQUIRED_ERROR =
  'Abre un turno de caja para registrar ventas en mostrador o mesas'

export const CASH_EXPENSE_CATEGORIES = [
  'Insumos',
  'Envíos',
  'Servicios',
  'Mantenimiento',
  'Otros',
] as const

export type CashExpenseCategory = (typeof CASH_EXPENSE_CATEGORIES)[number]

export interface CashShiftForCalculation {
  id?: string
  storeId?: string
  openingAmount: number
  openedAt: Date | string
  closedAt?: Date | string | null
  countedCash?: number | null
}

export interface CashOrderForCalculation {
  storeId?: string
  status: 'PENDING' | 'PREPARING' | 'COMPLETED' | 'CANCELLED'
  totalAmount: number
  paymentMethod: CashPaymentMethod
  confirmedAt?: Date | string | null
  createdAt: Date | string
  cashShiftId?: string | null
}

export interface CashMovementForCalculation {
  type: CashMovementType
  amount: number
}

export interface ShiftSummary {
  openingAmount: number
  cashSalesTotal: number
  transferSalesTotal: number
  cardSalesTotal: number
  cashInTotal: number
  cashOutTotal: number
  expectedCash: number
  countedCash: number | null
  difference: number | null
}

export interface SerializedCashMovement {
  id: string
  type: CashMovementType
  amount: number
  reason: string
  createdAt: string
}

export interface SerializedCashShift {
  id: string
  status: CashShiftStatus
  openingAmount: number
  openedAt: string
  closedAt: string | null
  notes: string | null
  movements: SerializedCashMovement[]
  summary: ShiftSummary
}

/** Cortes cerrados que se muestran por defecto (sin filtro de fecha). */
export const RECENT_CLOSED_SHIFTS_LIMIT = 3

export interface CashRegisterState {
  activeShift: SerializedCashShift | null
  closedShifts: SerializedCashShift[]
  /** Total de cortes cerrados del negocio, sin importar el filtro aplicado. */
  closedShiftsTotal: number
}

export type OpenShiftActionResult =
  | { success: true; shiftId: string }
  | { error: string }

export type AddCashMovementActionResult =
  | { success: true; movementId: string }
  | { error: string }

export type CloseShiftActionResult =
  | {
      success: true
      expectedCash: number
      countedCash: number
      difference: number
    }
  | { error: string }

export type RecordCashExpenseActionResult =
  | { success: true; expenseId: string; deductedFromCash: boolean }
  | { success: false; error: string }
