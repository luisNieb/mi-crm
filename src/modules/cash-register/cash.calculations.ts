import type {
  CashMovementForCalculation,
  CashOrderForCalculation,
  CashShiftForCalculation,
  ShiftSummary,
} from './cash.types'

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

export function calculateCashDifference(
  countedCash: number,
  expectedCash: number
): number {
  return roundCurrency(countedCash - expectedCash)
}

/**
 * Calcula el arqueo de un turno a partir de sus ventas y movimientos.
 *
 * Solo consideran órdenes COMPLETED dentro de la ventana del turno
 * (`openedAt <= confirmedAt ?? createdAt <= closedAt ?? now`).
 */
export function calculateShiftSummary(
  shift: CashShiftForCalculation,
  orders: CashOrderForCalculation[],
  movements: CashMovementForCalculation[],
  now: Date = new Date()
): ShiftSummary {
  const openedAtMs = toDate(shift.openedAt).getTime()
  const closedAtMs = toDate(shift.closedAt ?? now).getTime()

  let cashSalesTotal = 0
  let transferSalesTotal = 0
  let cardSalesTotal = 0

  for (const order of orders) {
    if (order.status !== 'COMPLETED') continue
    if (
      shift.storeId &&
      order.storeId &&
      shift.storeId !== order.storeId
    ) {
      continue
    }

    // Si la orden está vinculada explícitamente a un turno, mandan los IDs.
    // Los pedidos históricos sin vínculo conservan el cálculo por ventana.
    if (shift.id && typeof order.cashShiftId === 'string') {
      if (order.cashShiftId !== shift.id) continue
    } else {
      const soldAtMs = toDate(order.confirmedAt ?? order.createdAt).getTime()
      if (soldAtMs < openedAtMs || soldAtMs > closedAtMs) continue
    }

    const amount = Number.isFinite(order.totalAmount) ? order.totalAmount : 0

    if (order.paymentMethod === 'TRANSFER') {
      transferSalesTotal += amount
    } else if (order.paymentMethod === 'CARD') {
      cardSalesTotal += amount
    } else {
      cashSalesTotal += amount
    }
  }

  let cashInTotal = 0
  let cashOutTotal = 0

  for (const movement of movements) {
    const amount = Number.isFinite(movement.amount) ? movement.amount : 0
    if (movement.type === 'IN') {
      cashInTotal += amount
    } else {
      cashOutTotal += amount
    }
  }

  const openingAmount = Number.isFinite(shift.openingAmount)
    ? shift.openingAmount
    : 0
  const expectedCash = roundCurrency(
    openingAmount + cashSalesTotal + cashInTotal - cashOutTotal
  )
  const countedCash =
    typeof shift.countedCash === 'number' &&
    Number.isFinite(shift.countedCash)
      ? shift.countedCash
      : null
  const difference =
    countedCash !== null
      ? calculateCashDifference(countedCash, expectedCash)
      : null

  return {
    openingAmount: roundCurrency(openingAmount),
    cashSalesTotal: roundCurrency(cashSalesTotal),
    transferSalesTotal: roundCurrency(transferSalesTotal),
    cardSalesTotal: roundCurrency(cardSalesTotal),
    cashInTotal: roundCurrency(cashInTotal),
    cashOutTotal: roundCurrency(cashOutTotal),
    expectedCash,
    countedCash,
    difference,
  }
}
