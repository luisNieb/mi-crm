import { Prisma } from "@/src/generated/prisma"
import { ColorVariant } from "@/src/types/catalog"


export interface StockAdjustmentItem {
  productId: string | null
  color: string
  size: string
  quantity: number
}

export interface StockDeductionItem {
  variantId: string
  productId: string
  color: string
  size: string
  previousStock: number
  newStock: number
  productName: string
  variantLabel: string
}

/**
 * Calcula las piezas disponibles de una variante específica.
 */
export function getVariantStock(
  variants: ColorVariant[],
  color: string,
  size: string
): number {
  const variant = variants.find(
    (v) => v.color.trim().toLowerCase() === color.trim().toLowerCase()
  )
  if (!variant) return 0

  const sizeObj = variant.sizes.find(
    (s) => s.size.trim().toLowerCase() === size.trim().toLowerCase()
  )
  if (!sizeObj || !sizeObj.available) return 0

  return typeof sizeObj.stock === 'number' ? Math.max(0, sizeObj.stock) : 0
}

/**
 * Suma el inventario total de todas las variantes de un producto.
 */
export function getTotalProductStock(variants: ColorVariant[]): number {
  return variants.reduce((total, variant) => {
    const variantSum = variant.sizes.reduce((acc, s) => {
      if (!s.available) return acc
      return acc + (typeof s.stock === 'number' ? Math.max(0, s.stock) : 0)
    }, 0)
    return total + variantSum
  }, 0)
}

/**
 * Suma existencias sin importar el flag `available` (útil para alertas de
 * stock bajo donde una variante agotada debe contar como 0).
 */
export function getRawTotalProductStock(variants: ColorVariant[]): number {
  return variants.reduce(
    (total, variant) =>
      total +
      variant.sizes.reduce(
        (acc, s) =>
          acc + (typeof s.stock === 'number' ? Math.max(0, s.stock) : 0),
        0
      ),
    0
  )
}

/** Umbral de stock bajo configurado (o 5 por defecto para insumos internos). */
export function resolveLowStockThreshold(product: {
  isInternalSupply?: boolean
  lowStockThreshold?: number | null
}): number | null {
  if (typeof product.lowStockThreshold === 'number') {
    return Math.max(0, product.lowStockThreshold)
  }
  return product.isInternalSupply ? 5 : null
}

/**
 * Descuenta (-1) o devuelve (+1) existencias dentro de una transacción Prisma.
 * Si el stock llega a 0, marca available = false; si sube de 0, marca available = true.
 */
export async function applyStockDeltaInTx(
  tx: Prisma.TransactionClient,
  items: StockAdjustmentItem[],
  direction: 'DECREMENT' | 'INCREMENT'
): Promise<StockDeductionItem[]> {
  const validItems = items.filter((item) => Boolean(item.productId))
  if (validItems.length === 0) return []

  const changedItems: StockDeductionItem[] = []

  // Agrupar por productId para hacer una sola lectura/escritura por producto
  const byProduct = new Map<string, StockAdjustmentItem[]>()
  for (const item of validItems) {
    const pid = item.productId!
    const list = byProduct.get(pid) || []
    list.push(item)
    byProduct.set(pid, list)
  }

  const sortedEntries = Array.from(byProduct.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  )

  for (const [productId, productItems] of sortedEntries) {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`

    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, variants: true, trackStock: true },
    })

    if (!product || !Array.isArray(product.variants)) continue
    // Los productos preparados sin control de stock no descuentan ni reintegran.
    if (!product.trackStock) continue

    const variants = structuredClone(
      product.variants as unknown as ColorVariant[]
    )

    for (const adj of productItems) {
      const variant = variants.find(
        (v) => v.color.trim().toLowerCase() === adj.color.trim().toLowerCase()
      )
      if (!variant) continue

      const sizeObj = variant.sizes.find(
        (s) => s.size.trim().toLowerCase() === adj.size.trim().toLowerCase()
      )
      if (!sizeObj) continue

      const currentStock =
        typeof sizeObj.stock === 'number' ? sizeObj.stock : 0
      const nextStock =
        direction === 'DECREMENT'
          ? Math.max(0, currentStock - adj.quantity)
          : currentStock + adj.quantity

      sizeObj.stock = nextStock
      sizeObj.available = nextStock > 0

      if (direction === 'DECREMENT') {
        changedItems.push({
          variantId: `${product.id}:${variant.color}:${sizeObj.size}`,
          productId: product.id,
          color: variant.color,
          size: sizeObj.size,
          previousStock: currentStock,
          newStock: nextStock,
          productName: product.name,
          variantLabel: `${variant.color} · ${sizeObj.size}`,
        })
      }
    }

    await tx.product.update({
      where: { id: productId },
      data: {
        variants: variants as unknown as Prisma.InputJsonValue,
      },
    })
  }

  return changedItems
}