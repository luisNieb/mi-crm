import type { ColorVariant } from '@/src/types/catalog'

export function roundUnitPrice(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function normalizePriceOverride(
  value: number | null | undefined
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null
  }
  return roundUnitPrice(value)
}

export interface ResolveUnitPriceParams {
  /** Precio base del producto (menudeo / individual). */
  basePrice: number
  /** Precio por volumen opcional. */
  wholesalePrice?: number | null
  /** Cantidad de la partida. */
  quantity?: number
  /** Precio específico de la talla/variante; si es > 0 tiene prioridad absoluta. */
  variantPriceOverride?: number | null
  /** Resultado de la regla de mayoreo de la tienda para esta partida. */
  qualifiesWholesale?: boolean
}

export interface ResolvedUnitPrice {
  unitPrice: number
  isWholesale: boolean
  savingsPerUnit: number
  usesVariantPrice: boolean
}

/**
 * Resolver centralizado de precios unitarios:
 * 1. Si la variante tiene priceOverride > 0, ese precio manda.
 * 2. Si no, aplica mayoreo cuando la regla de volumen está desbloqueada.
 * 3. En cualquier otro caso usa el precio base.
 */
export function resolveUnitPrice(
  params: ResolveUnitPriceParams
): ResolvedUnitPrice {
  const basePrice = roundUnitPrice(Math.max(0, params.basePrice))
  const override = normalizePriceOverride(params.variantPriceOverride)

  if (override !== null) {
    return {
      unitPrice: override,
      isWholesale: false,
      savingsPerUnit: roundUnitPrice(Math.max(0, basePrice - override)),
      usesVariantPrice: true,
    }
  }

  const wholesalePrice = Math.max(0, Number(params.wholesalePrice ?? 0) || 0)
  const isWholesale =
    Boolean(params.qualifiesWholesale) && wholesalePrice > 0
  const unitPrice = roundUnitPrice(isWholesale ? wholesalePrice : basePrice)

  return {
    unitPrice,
    isWholesale,
    savingsPerUnit: roundUnitPrice(Math.max(0, basePrice - unitPrice)),
    usesVariantPrice: false,
  }
}

/** Precio base efectivo de una variante (override si existe, si no base). */
export function getEffectiveBasePrice(
  basePrice: number,
  variantPriceOverride?: number | null
): number {
  return resolveUnitPrice({
    basePrice,
    variantPriceOverride,
  }).unitPrice
}

/** Busca el priceOverride > 0 de una variante/talla normalizando mayúsculas. */
export function getVariantPriceOverride(
  variants: ColorVariant[] | undefined | null,
  color?: string | null,
  size?: string | null
): number | null {
  if (!Array.isArray(variants) || !color || !size) return null
  const normalizedColor = color.trim().toLowerCase()
  const normalizedSize = size.trim().toLowerCase()

  const variant = variants.find(
    (entry) => entry.color.trim().toLowerCase() === normalizedColor
  )
  if (!variant) return null

  const sizeObj = variant.sizes.find(
    (entry) => entry.size.trim().toLowerCase() === normalizedSize
  )
  return normalizePriceOverride(sizeObj?.priceOverride)
}
