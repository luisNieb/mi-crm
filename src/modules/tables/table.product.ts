import type { TableProduct } from './table.types'

export interface TableProductCombo {
  color: string
  size: string
  stock?: number
}

export function isTableSizeAvailable(
  size: { available: boolean; stock?: number },
  trackStock: boolean
): boolean {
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

  const combos: TableProductCombo[] = []
  for (const variant of product.variants) {
    for (const size of variant.sizes) {
      if (!isTableSizeAvailable(size, trackStock)) continue
      combos.push({
        color: variant.color,
        size: size.size,
        stock:
          trackStock && typeof size.stock === 'number'
            ? Math.max(0, size.stock)
            : undefined,
      })
    }
  }
  return combos
}
