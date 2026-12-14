export type CashPaymentMethod = 'CASH' | 'TRANSFER' | 'CARD'
export type CashShiftStatus = 'OPEN' | 'CLOSED'
export type CashMovementType = 'IN' | 'OUT'

export interface CashShiftForCalculation {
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

export interface CashRegisterState {
  activeShift: SerializedCashShift | null
  closedShifts: SerializedCashShift[]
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
