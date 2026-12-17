export interface CashTenderedValues {
  cashReceived: number
  changeGiven: number
  missingAmount: number
  isValid: boolean
}

export function roundCash(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function parseCashInput(raw: string): number {
  const normalized = raw.trim().replace(',', '.')
  if (!normalized) return 0
  const value = Number(normalized)
  if (!Number.isFinite(value) || value < 0) return 0
  return roundCash(value)
}

export function formatCashInput(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return ''
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2)
}

export function formatCashMoney(amount: number): string {
  return amount.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function getCashTenderedValues(
  totalAmount: number,
  cashReceived: number
): CashTenderedValues {
  const total = roundCash(Math.max(0, Number.isFinite(totalAmount) ? totalAmount : 0))
  const cash = roundCash(
    Math.max(0, Number.isFinite(cashReceived) ? cashReceived : 0)
  )
  const missingAmount = roundCash(Math.max(0, total - cash))
  const changeGiven = roundCash(Math.max(0, cash - total))
  return {
    cashReceived: cash,
    changeGiven,
    missingAmount,
    isValid: cash >= total,
  }
}

export function isOrderAlreadyPaid(order: {
  source?: string | null
  cashReceived?: number | null
}): boolean {
  return order.cashReceived != null || order.source === 'POS'
}

export function validateCashTender(
  totalAmount: number,
  cashReceived: number | null | undefined
): { success: true; cashReceived: number; changeGiven: number } | { success: false; error: string } {
  if (
    typeof cashReceived !== 'number' ||
    !Number.isFinite(cashReceived) ||
    cashReceived < 0
  ) {
    return {
      success: false,
      error: 'Ingresa el monto recibido en efectivo.',
    }
  }

  const total = roundCash(Math.max(0, totalAmount))
  const cash = roundCash(cashReceived)

  if (cash < total) {
    return {
      success: false,
      error: 'El monto recibido es menor al total a pagar.',
    }
  }

  return {
    success: true,
    cashReceived: cash,
    changeGiven: roundCash(cash - total),
  }
}
