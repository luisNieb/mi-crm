import type { Prisma } from '@/src/generated/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import type { ColorVariant } from '@/src/types/catalog'
import type { StockDeductionItem } from '../inventory/stock.service'
import { resolveUnitPrice } from '@/src/lib/pricing'
import {
  getAddonsUnitTotal,
  resolveAddonSnapshots,
  roundAddonMoney,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'
import { roundCurrency } from './table.service'
import type { TableSessionAddItemInput } from './table.types'

export interface PreparedTableSessionItem {
  productId: string
  variantId: string | null
  productName: string
  variantLabel: string | null
  quantity: number
  unitPrice: number
  selectedAddons: SelectedAddonSnapshot[]
  addonsTotal: number
  notes: string | null
}

interface StockRequest {
  key: string
  productId: string
  variantIndex: number
  sizeIndex: number
  requested: number
  productName: string
  variantColor: string
  sizeLabel: string
  availableStock: number
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

/**
 * Valida producto, variante y existencias, y descuenta el inventario dentro de
 * una transacción Prisma. Las líneas sin variantes (catálogos de alimentos o
 * servicios) se aceptan tal cual, igual que en el punto de venta.
 */
export async function prepareTableSessionItemsInTx(
  tx: Prisma.TransactionClient,
  storeId: string,
  trackStock: boolean,
  inputs: TableSessionAddItemInput[]
): Promise<{
  items: PreparedTableSessionItem[]
  deductedItems: StockDeductionItem[]
}> {
  const productIds = Array.from(new Set(inputs.map((item) => item.productId)))

  const dbProducts = await tx.product.findMany({
    where: {
      id: { in: productIds },
      storeId,
      isActive: true,
      isInternalSupply: false,
    },
    select: {
      id: true,
      name: true,
      retailPrice: true,
      variants: true,
      trackStock: true,
      addons: {
        where: { isAvailable: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          price: true,
          isAvailable: true,
          sortOrder: true,
        },
      },
    },
  })

  const productMap = new Map(dbProducts.map((product) => [product.id, product]))
  const variantsByProduct = new Map<string, ColorVariant[]>()

  for (const product of dbProducts) {
    variantsByProduct.set(
      product.id,
      normalizeStoredVariants(product.variants)
    )
  }

  const preparedItems: PreparedTableSessionItem[] = []
  const stockRequests = new Map<string, StockRequest>()

  for (const input of inputs) {
    const product = productMap.get(input.productId)
    if (!product) {
      throw new Error(
        'Uno de los productos seleccionados ya no está disponible en tu tienda.'
      )
    }

    const variants = variantsByProduct.get(product.id) ?? []
    const quantity = Math.max(1, Math.floor(input.quantity))
    let variantId: string | null = null
    let variantLabel: string | null = null
    let variantPriceOverride: number | null = null

    if (variants.length > 0) {
      const color = input.color?.trim() || ''
      const size = input.size?.trim() || ''
      if (!color || !size) {
        throw new Error(
          `Selecciona todas las opciones de ${product.name} antes de continuar.`
        )
      }

      const variantIndex = variants.findIndex(
        (variant) => normalizeText(variant.color) === normalizeText(color)
      )
      if (variantIndex === -1) {
        throw new Error(
          `No encontramos la opción "${color}" de ${product.name}.`
        )
      }

      const variant = variants[variantIndex]
      const sizeIndex = variant.sizes.findIndex(
        (entry) => normalizeText(entry.size) === normalizeText(size)
      )
      const sizeObj = sizeIndex >= 0 ? variant.sizes[sizeIndex] : undefined

      if (!sizeObj || (product.trackStock && !sizeObj.available)) {
        throw new Error(
          `La opción ${variant.color} / ${size} de ${product.name} no está disponible.`
        )
      }

      variantId = `${product.id}:${variant.color}:${sizeObj.size}`
      variantLabel = `${variant.color} · ${sizeObj.size}`
      variantPriceOverride =
        typeof sizeObj.priceOverride === 'number' &&
        sizeObj.priceOverride > 0
          ? sizeObj.priceOverride
          : null

      if (
        trackStock &&
        product.trackStock &&
        typeof sizeObj.stock === 'number'
      ) {
        const key = `${product.id}::${variantIndex}::${sizeIndex}`
        const existing = stockRequests.get(key)
        const requested = (existing?.requested ?? 0) + quantity
        stockRequests.set(key, {
          key,
          productId: product.id,
          variantIndex,
          sizeIndex,
          requested,
          productName: product.name,
          variantColor: variant.color,
          sizeLabel: sizeObj.size,
          availableStock: Math.max(0, Math.floor(sizeObj.stock)),
        })
      }
    }

    const resolvedAddons = resolveAddonSnapshots(
      product.addons ?? [],
      input.selectedAddons,
      product.name
    )
    if (!resolvedAddons.ok) {
      throw new Error(resolvedAddons.error)
    }
    const addonsUnitTotal = getAddonsUnitTotal(resolvedAddons.addons)
    const baseUnitPrice = resolveUnitPrice({
      basePrice: Number(product.retailPrice),
      variantPriceOverride,
    }).unitPrice

    preparedItems.push({
      productId: product.id,
      variantId,
      productName: product.name,
      variantLabel,
      quantity,
      unitPrice: roundCurrency(baseUnitPrice + addonsUnitTotal),
      selectedAddons: resolvedAddons.addons,
      addonsTotal: roundAddonMoney(addonsUnitTotal * quantity),
      notes: input.notes?.trim() || null,
    })
  }

  // Primero validamos todas las existencias para no descontar parcialmente si
  // alguna línea excede lo disponible.
  for (const request of stockRequests.values()) {
    const label = `${request.productName} (${request.variantColor} / ${request.sizeLabel})`
    if (request.availableStock <= 0) {
      throw new Error(`No hay existencias de ${label}.`)
    }
    if (request.requested > request.availableStock) {
      throw new Error(
        `Solo quedan ${request.availableStock} ${
          request.availableStock === 1 ? 'pieza' : 'piezas'
        } de ${label}.`
      )
    }
  }

  const deductedItems: StockDeductionItem[] = []

  if (trackStock && stockRequests.size > 0) {
    const changedByProduct = new Map<string, ColorVariant[]>()

    for (const request of stockRequests.values()) {
      const variants =
        changedByProduct.get(request.productId) ??
        variantsByProduct.get(request.productId) ??
        []
      const variant = variants[request.variantIndex]
      const sizeObj = variant?.sizes[request.sizeIndex]
      if (!sizeObj || typeof sizeObj.stock !== 'number') continue

      const previousStock = Math.max(0, sizeObj.stock)
      const newStock = Math.max(0, previousStock - request.requested)
      sizeObj.stock = newStock
      sizeObj.available = newStock > 0
      changedByProduct.set(request.productId, variants)

      deductedItems.push({
        variantId: `${request.productId}:${request.variantColor}:${request.sizeLabel}`,
        productId: request.productId,
        color: request.variantColor,
        size: request.sizeLabel,
        previousStock,
        newStock,
        productName: request.productName,
        variantLabel: `${request.variantColor} · ${request.sizeLabel}`,
      })
    }

    for (const [productId, variants] of changedByProduct.entries()) {
      await tx.product.update({
        where: { id: productId },
        data: {
          variants: variants as unknown as Prisma.InputJsonValue,
        },
      })
    }
  }

  return { items: preparedItems, deductedItems }
}

function parseVariantIdentifier(
  productId: string,
  variantId: string | null,
  variantLabel: string | null
): { color: string; size: string } | null {
  if (variantId) {
    const prefix = `${productId}:`
    if (variantId.startsWith(prefix)) {
      const rest = variantId.slice(prefix.length)
      const separatorIndex = rest.indexOf(':')
      if (separatorIndex > 0 && separatorIndex < rest.length - 1) {
        return {
          color: rest.slice(0, separatorIndex),
          size: rest.slice(separatorIndex + 1),
        }
      }
    }
  }

  if (variantLabel) {
    const parts = variantLabel.split(' · ')
    if (parts.length >= 2) {
      return {
        color: parts[0],
        size: parts.slice(1).join(' · '),
      }
    }
  }

  return null
}

/**
 * Reintegra las piezas de una partida cancelada a la variante del producto
 * dentro de la misma transacción Prisma del cambio de estado.
 */
export async function restoreCancelledTableItemStockInTx(
  tx: Prisma.TransactionClient,
  storeId: string,
  trackStock: boolean,
  item: {
    productId: string
    variantId: string | null
    variantLabel: string | null
    quantity: number
  }
): Promise<boolean> {
  if (!trackStock) return false

  const product = await tx.product.findFirst({
    where: { id: item.productId, storeId },
    select: { id: true, variants: true, trackStock: true },
  })
  if (!product || !product.trackStock) return false

  const variants = normalizeStoredVariants(product.variants)
  if (variants.length === 0) return false

  const target = parseVariantIdentifier(
    item.productId,
    item.variantId,
    item.variantLabel
  )
  if (!target) return false

  const variant = variants.find(
    (entry) => normalizeText(entry.color) === normalizeText(target.color)
  )
  if (!variant) return false

  const sizeObj = variant.sizes.find(
    (entry) => normalizeText(entry.size) === normalizeText(target.size)
  )
  if (!sizeObj) return false

  const currentStock =
    typeof sizeObj.stock === 'number' ? Math.max(0, sizeObj.stock) : 0
  const restoredStock = currentStock + Math.max(1, Math.floor(item.quantity))
  sizeObj.stock = restoredStock
  sizeObj.available = true

  await tx.product.update({
    where: { id: product.id },
    data: {
      variants: variants as unknown as Prisma.InputJsonValue,
    },
  })

  return true
}
