import type { LoyaltyProgress, LoyaltyType } from './loyalty.types'

/** 1 punto por cada $100 de compra. */
export const POINTS_PER_CURRENCY_UNIT = 100
/** 1 sello por compra. */
export const STAMPS_PER_PURCHASE = 1

export function calculateLoyaltyProgress(input: {
  loyaltyType: LoyaltyType
  target: number
  stampsCount: number
  pointsBalance: number
}): LoyaltyProgress {
  const target = Math.max(1, Math.floor(input.target || 1))
  const rawCurrent =
    input.loyaltyType === 'STAMPS'
      ? Math.max(0, Math.floor(input.stampsCount || 0))
      : Math.max(0, Math.floor(input.pointsBalance || 0))
  const current = Math.min(rawCurrent, target)
  const remaining = Math.max(0, target - rawCurrent)

  return {
    type: input.loyaltyType,
    current: rawCurrent,
    target,
    remaining,
    isRewardReady: rawCurrent >= target,
    ratio: Math.min(1, Math.max(0, current / target)),
  }
}

export function calculateEarnedUnits(
  loyaltyType: LoyaltyType,
  totalAmount: number
): number {
  if (loyaltyType === 'STAMPS') return STAMPS_PER_PURCHASE
  const safeAmount = Number.isFinite(totalAmount) ? Math.max(0, totalAmount) : 0
  if (safeAmount <= 0) return 0
  return Math.max(1, Math.floor(safeAmount / POINTS_PER_CURRENCY_UNIT))
}

export function loyaltyUnitLabel(
  loyaltyType: LoyaltyType,
  count: number
): string {
  if (loyaltyType === 'STAMPS') {
    return count === 1 ? 'sello' : 'sellos'
  }
  return count === 1 ? 'punto' : 'puntos'
}

export function getRewardSummary(input: {
  loyaltyType: LoyaltyType
  rewardDescription: string | null
  rewardDiscount: number
}): string {
  const description = input.rewardDescription?.trim()
  if (description) return description
  if (input.rewardDiscount > 0) {
    return `$${input.rewardDiscount.toLocaleString('es-MX')} de descuento`
  }
  return input.loyaltyType === 'STAMPS'
    ? 'Recompensa sorpresa al completar tu tarjeta'
    : 'Recompensa al completar tus puntos'
}
