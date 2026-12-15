import type { TableProduct } from './table.types'

export interface TableProductCombo {
  color: string
  size: string
  stock?: number
  priceOverride?: number | null
}

export function isTableSizeAvailable(
  size: { available: boolean; stock?: number },
  trackStock: boolean,
  productTrackStock = true
): boolean {
  // Producto preparado sin control de stock: siempre disponible.
  if (!productTrackStock) return true
  if (!size.available) return false
  if (!trackStock) return true
  if (typeof size.stock !== 'number') return true
  return size.stock > 0
}

export function getTableAvailableCombos(
  product: TableProduct,
  trackStock: boolean
): TableProductCombo[] {
  if (product.variants.length === 0) {
    return [{ color: 'Estándar', size: 'Único' }]
  }

  const productTracksStock = trackStock && product.trackStock
  const combos: TableProductCombo[] = []
  for (const variant of product.variants) {
    for (const size of variant.sizes) {
      if (
        !isTableSizeAvailable(size, trackStock, product.trackStock)
      ) {
        continue
      }
      combos.push({
        color: variant.color,
        size: size.size,
        stock:
          productTracksStock && typeof size.stock === 'number'
            ? Math.max(0, size.stock)
            : undefined,
        priceOverride:
          typeof size.priceOverride === 'number' && size.priceOverride > 0
            ? size.priceOverride
            : null,
      })
    }
  }
  return combos
}
