export interface AssistantCouponCandidate {
  code: string
  discountType: 'PERCENT' | 'FIXED'
  value: number
  minOrderAmount: number | null
  expiresAt: Date | string | null
  maxUses: number | null
  usedCount: number
  active: boolean
}

export interface AssistantLoyaltyConfig {
  loyaltyEnabled: boolean
  loyaltyType: string
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}

const MEXICO_TIME_ZONE = 'America/Mexico_City'

const couponDateFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: MEXICO_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

function formatMoneyAmount(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
  return `$${rounded.toLocaleString('es-MX')}`
}

function toTimestamp(value: Date | string | null | undefined): number | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  const ms = date.getTime()
  return Number.isFinite(ms) ? ms : null
}

/**
 * Filters a store's coupons down to those currently active, valid, non-expired,
 * and not yet exhausted by `maxUses`.
 */
export function filterActiveAssistantCoupons(
  coupons: readonly AssistantCouponCandidate[],
  now: Date = new Date()
): AssistantCouponCandidate[] {
  const nowMs = now.getTime()

  return coupons.filter((coupon) => {
    if (!coupon.active) return false
    if (!Number.isFinite(coupon.value) || coupon.value <= 0) return false

    if (coupon.expiresAt !== null && coupon.expiresAt !== undefined) {
      const expiresMs = toTimestamp(coupon.expiresAt)
      if (expiresMs === null || expiresMs <= nowMs) {
        return false
      }
    }

    if (coupon.maxUses !== null && coupon.maxUses !== undefined) {
      if ((coupon.usedCount ?? 0) >= coupon.maxUses) {
        return false
      }
    }

    return true
  })
}

/**
 * Formats active, non-expired store coupons into a concise grounding block
 * for the AI Catalog Assistant prompt.
 */
export function formatActiveCouponsSummary(
  coupons: readonly AssistantCouponCandidate[],
  now: Date = new Date()
): string {
  const activeCoupons = filterActiveAssistantCoupons(coupons, now)

  if (activeCoupons.length === 0) {
    return 'Cupones de descuento activos: Ninguno vigente en este momento.'
  }

  const lines = activeCoupons.map((coupon) => {
    const discountLabel =
      coupon.discountType === 'PERCENT'
        ? `${coupon.value}% de descuento`
        : `${formatMoneyAmount(coupon.value)} MXN de descuento`

    const minLabel =
      coupon.minOrderAmount !== null && coupon.minOrderAmount > 0
        ? `, compra mínima ${formatMoneyAmount(coupon.minOrderAmount)} MXN`
        : ''

    const expiresMs = toTimestamp(coupon.expiresAt)
    const expiryLabel =
      expiresMs !== null
        ? `, vigente hasta ${couponDateFormatter.format(new Date(expiresMs))}`
        : ''

    return `- Código ${coupon.code}: ${discountLabel}${minLabel}${expiryLabel}.`
  })

  return [
    `Cupones de descuento activos (${activeCoupons.length}) aplicables en el carrito:`,
    ...lines,
  ].join('\n')
}

/**
 * Formats the store's loyalty program status and online enrollment rule so the
 * assistant accurately explains how customers enroll directly in checkout.
 */
export function formatLoyaltyProgramSummary(
  config: AssistantLoyaltyConfig
): string {
  if (!config.loyaltyEnabled) {
    return 'Programa de lealtad: No activo en esta tienda.'
  }

  const unit = config.loyaltyType === 'POINTS' ? 'puntos' : 'sellos'
  const description = config.loyaltyRewardDescription?.trim()
  const rewardParts = [
    description ? `para obtener: ${description}` : null,
    config.loyaltyRewardDiscount > 0
      ? `(descuento ${formatMoneyAmount(config.loyaltyRewardDiscount)} MXN)`
      : null,
  ]
    .filter(Boolean)
    .join(' ')

  return [
    `Programa de lealtad ACTIVO: junta ${config.loyaltyTarget} ${unit}${
      rewardParts ? ` ${rewardParts}` : ''
    }.`,
    'Registro en línea: los clientes SÍ pueden obtener y activar su tarjeta de lealtad digital en línea directamente en el carrito del catálogo ingresando su nombre y teléfono de 10 dígitos al hacer su pedido (sin necesidad de acudir antes a tienda física).',
  ].join(' ')
}
