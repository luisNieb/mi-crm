import type {
  CouponForCalculation,
  CouponValidationResult,
} from './coupon.types'

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

function failure(error: string, subtotal: number): CouponValidationResult {
  return {
    valid: false,
    error,
    discountAmount: 0,
    finalTotal: roundCurrency(Math.max(0, subtotal)),
  }
}

/**
 * Valida vigencia, estado, límite de usos y monto mínimo de un cupón y
 * calcula el descuento final sin permitir totales negativos.
 */
export function validateAndCalculateCoupon(
  coupon: CouponForCalculation | null | undefined,
  subtotal: number,
  now: Date = new Date()
): CouponValidationResult {
  const safeSubtotal = Number.isFinite(subtotal)
    ? roundCurrency(Math.max(0, subtotal))
    : 0

  if (!coupon) {
    return failure('Cupón no encontrado.', safeSubtotal)
  }

  if (coupon.active === false) {
    return failure('Este cupón no está activo.', safeSubtotal)
  }

  if (coupon.expiresAt) {
    const expiresAt = toDate(coupon.expiresAt).getTime()
    if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
      return failure('Este cupón ya venció.', safeSubtotal)
    }
  }

  if (
    coupon.maxUses != null &&
    (coupon.usedCount ?? 0) >= coupon.maxUses
  ) {
    return failure('Este cupón ya alcanzó su límite de usos.', safeSubtotal)
  }

  if (
    coupon.minOrderAmount != null &&
    coupon.minOrderAmount > 0 &&
    safeSubtotal < coupon.minOrderAmount
  ) {
    return failure(
      `El cupón requiere una compra mínima de $${coupon.minOrderAmount.toLocaleString(
        'es-MX'
      )}.`,
      safeSubtotal
    )
  }

  const value = Number.isFinite(coupon.value) ? coupon.value : 0
  if (value <= 0) {
    return failure('Este cupón no tiene un valor de descuento válido.', safeSubtotal)
  }

  const rawDiscount =
    coupon.discountType === 'PERCENT'
      ? safeSubtotal * (value / 100)
      : value
  const discountAmount = roundCurrency(
    Math.min(safeSubtotal, Math.max(0, rawDiscount))
  )
  const finalTotal = roundCurrency(Math.max(0, safeSubtotal - discountAmount))

  return {
    valid: true,
    discountAmount,
    finalTotal,
  }
}
