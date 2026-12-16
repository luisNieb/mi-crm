import type { BusinessType, WholesaleRuleType } from '@/src/generated/prisma'
import type { ColorVariant } from '@/src/types/catalog'
import {
  getEffectiveBasePrice,
  getVariantPriceOverride,
  resolveUnitPrice,
} from '@/src/lib/pricing'
import {
  getAddonsKey,
  getAddonsUnitTotal,
  resolveAddonSnapshots,
  roundAddonMoney,
  type ProductAddonOption,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'

export { resolveUnitPrice }

/**
 * Lógica pura de precios y disponibilidad para pedidos.
 *
 * Este módulo no importa Prisma ni APIs de Next.js a propósito: puede usarse
 * tanto en Server Actions (mostrador y WhatsApp) como en componentes cliente
 * para previsualizar el total sin duplicar reglas de negocio.
 */

/** Valor numérico que puede venir de un Decimal de Prisma o de la UI. */
type NumericLike = number | string | { toString(): string }

export interface OrderPricingStoreConfig {
  businessType?: BusinessType | null
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount?: number | null
  /**
   * Mínimo de piezas para aplicar el precio de volumen.
   * Se conserva como alias explícito de `wholesaleMinPieces` para que el
   * contrato pueda crecer sin cambiar las acciones que ya lo consumen.
   */
  wholesaleMinQty?: number | null
  retailPriceLabel?: string | null
  wholesalePriceLabel?: string | null
  option1Label?: string | null
  option2Label?: string | null
  trackStock: boolean
}

/** Campos de tienda que llegan directo desde Prisma. */
export interface OrderPricingStoreSource {
  businessType?: BusinessType | null
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount?: NumericLike | null
  retailPriceLabel?: string | null
  wholesalePriceLabel?: string | null
  option1Label?: string | null
  option2Label?: string | null
  trackStock: boolean
}

export interface OrderPricingProduct {
  id: string
  name: string
  retailPrice: number
  wholesalePrice: number
  variants: ColorVariant[]
  /** Si es `false`, el producto ya no puede venderse. */
  isActive?: boolean
  /** Control de existencias individual del producto. */
  trackStock?: boolean
  /** Extras disponibles del producto (ya filtrados o con isAvailable). */
  addons?: ProductAddonOption[]
}

export interface OrderPricingLine {
  product: OrderPricingProduct
  color: string
  size: string
  quantity: number
  /** Precio específico de la variante/talla elegida (si ya se conoce). */
  variantPriceOverride?: number | null
  /** Snapshots ya resueltos de extras (servidor o checkout de mesa). */
  selectedAddons?: SelectedAddonSnapshot[]
  /**
   * IDs de extras elegidos por el cliente. Si no hay snapshots, se resuelven
   * contra `product.addons`.
   */
  selectedAddonIds?: string[]
}

export interface EvaluatedOrderItem {
  productId: string
  productName: string
  color: string
  size: string
  quantity: number
  retailPrice: number
  wholesalePrice: number
  /** Precio unitario base (sin extras). */
  appliedUnitPrice: number
  /** Suma de extras por unidad. */
  addonsUnitTotal: number
  /** Total de extras de la línea (por unidad × cantidad). */
  addonsTotal: number
  selectedAddons: SelectedAddonSnapshot[]
  isWholesaleItem: boolean
  /** (appliedUnitPrice + addonsUnitTotal) × cantidad */
  subtotal: number
  savings: number
}

export interface OrderPricingResult {
  items: EvaluatedOrderItem[]
  totalPieces: number
  retailSubtotal: number
  totalAmount: number
  totalSavings: number
  isWholesale: boolean
}

/** Fila normalizada, lista para `orderItem.createMany` / `create: [...]`. */
export interface NormalizedOrderItem {
  productId: string
  productName: string
  color: string
  size: string
  quantity: number
  /** Precio unitario total (base/variante + extras por unidad). */
  unitPrice: number
  selectedAddons: SelectedAddonSnapshot[]
  /** Total de extras de la línea (por unidad × cantidad). */
  addonsTotal: number
}

export interface StockValidationIssue {
  productId: string
  productName: string
  color: string
  size: string
  requested: number
  available: number
  message: string
}

export interface StockValidationResult {
  valid: boolean
  errors: string[]
  issues: StockValidationIssue[]
}

export type PrepareOrderResult =
  | {
      success: true
      pricing: OrderPricingResult
      items: NormalizedOrderItem[]
    }
  | { success: false; error: string }

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100
}

function toPositiveInteger(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

/** Convierte la tienda de Prisma al contrato de precios compartido. */
export function buildStorePricingConfig(
  store: OrderPricingStoreSource
): OrderPricingStoreConfig {
  return {
    businessType: store.businessType ?? null,
    wholesaleRuleType: store.wholesaleRuleType,
    wholesaleMinPieces: store.wholesaleMinPieces,
    wholesaleMinAmount:
      store.wholesaleMinAmount == null
        ? null
        : Number(store.wholesaleMinAmount),
    wholesaleMinQty: store.wholesaleMinPieces,
    retailPriceLabel: store.retailPriceLabel ?? null,
    wholesalePriceLabel: store.wholesalePriceLabel ?? null,
    option1Label: store.option1Label ?? null,
    option2Label: store.option2Label ?? null,
    trackStock: store.trackStock,
  }
}

function getMinQty(config: OrderPricingStoreConfig): number {
  const candidate = config.wholesaleMinQty ?? config.wholesaleMinPieces
  return Math.max(1, toPositiveInteger(candidate) || 1)
}

/** Calcula el subtotal de una partida con redondeo monetario. */
export function calculateSubtotal(
  unitPrice: number,
  quantity: number
): number {
  return roundCurrency(Math.max(0, unitPrice) * toPositiveInteger(quantity))
}

/**
 * Calcula precios, subtotales y ahorro aplicando la regla de volumen de la
 * tienda. Misma semántica que el carrito público:
 * - MIN_PIECES: todo el pedido alcanza el mínimo de piezas.
 * - PER_MODEL: cada producto alcanza el mínimo por modelo.
 * - MIN_AMOUNT: el subtotal a menudeo alcanza el monto mínimo.
 */
export function calculateOrderPricing(
  rawLines: OrderPricingLine[],
  config: OrderPricingStoreConfig
): OrderPricingResult {
  const lines = rawLines
    .map((line) => {
      let selectedAddons = line.selectedAddons
      if (!selectedAddons) {
        const resolved = resolveAddonSnapshots(
          line.product.addons ?? [],
          (line.selectedAddonIds ?? []).map((id) => ({ id })),
          line.product.name
        )
        if (!resolved.ok) {
          throw new Error(resolved.error)
        }
        selectedAddons = resolved.addons
      }
      return {
        ...line,
        selectedAddons,
        quantity: toPositiveInteger(line.quantity),
        variantPriceOverride:
          line.variantPriceOverride ??
          getVariantPriceOverride(
            line.product.variants,
            line.color,
            line.size
          ),
      }
    })
    .filter((line) => line.quantity > 0)

  const totalPieces = lines.reduce((sum, line) => sum + line.quantity, 0)
  const retailSubtotal = roundCurrency(
    lines.reduce(
      (sum, line) =>
        sum +
        (getEffectiveBasePrice(
          line.product.retailPrice,
          line.variantPriceOverride
        ) +
          getAddonsUnitTotal(line.selectedAddons)) *
          line.quantity,
      0
    )
  )

  const piecesByModel = lines.reduce<Record<string, number>>((acc, line) => {
    acc[line.product.id] = (acc[line.product.id] || 0) + line.quantity
    return acc
  }, {})

  const minQty = getMinQty(config)
  const minAmount = Number(config.wholesaleMinAmount ?? 0)

  let globalWholesale = false
  if (config.wholesaleRuleType === 'MIN_AMOUNT') {
    globalWholesale = retailSubtotal >= minAmount
  } else if (config.wholesaleRuleType === 'PER_MODEL') {
    globalWholesale = Object.values(piecesByModel).some(
      (pieces) => pieces >= minQty
    )
  } else {
    globalWholesale = totalPieces >= minQty
  }

  const items = lines.map<EvaluatedOrderItem>((line) => {
    const qualifiesWholesale =
      config.wholesaleRuleType === 'PER_MODEL'
        ? (piecesByModel[line.product.id] || 0) >= minQty
        : globalWholesale

    const { unitPrice, isWholesale, savingsPerUnit } = resolveUnitPrice({
      basePrice: line.product.retailPrice,
      wholesalePrice: line.product.wholesalePrice,
      quantity: line.quantity,
      variantPriceOverride: line.variantPriceOverride,
      qualifiesWholesale,
    })
    const selectedAddons = line.selectedAddons ?? []
    const addonsUnitTotal = getAddonsUnitTotal(selectedAddons)

    return {
      productId: line.product.id,
      productName: line.product.name,
      color: line.color,
      size: line.size,
      quantity: line.quantity,
      retailPrice: roundCurrency(Math.max(0, line.product.retailPrice)),
      wholesalePrice: roundCurrency(Math.max(0, line.product.wholesalePrice)),
      appliedUnitPrice: unitPrice,
      addonsUnitTotal,
      addonsTotal: roundAddonMoney(addonsUnitTotal * line.quantity),
      selectedAddons,
      isWholesaleItem: isWholesale,
      subtotal: calculateSubtotal(unitPrice + addonsUnitTotal, line.quantity),
      savings: roundCurrency(savingsPerUnit * line.quantity),
    }
  })

  const totalAmount = roundCurrency(
    items.reduce((sum, item) => sum + item.subtotal, 0)
  )
  const totalSavings = roundCurrency(
    Math.max(0, retailSubtotal - totalAmount)
  )

  return {
    items,
    totalPieces,
    retailSubtotal,
    totalAmount,
    totalSavings,
    isWholesale: items.some((item) => item.isWholesaleItem),
  }
}

function normalizeOption(value: string): string {
  return value.trim().toLowerCase()
}

function findVariant(
  product: OrderPricingProduct,
  color: string
): ColorVariant | undefined {
  return product.variants.find(
    (variant) => normalizeOption(variant.color) === normalizeOption(color)
  )
}

function getAvailableVariantStock(
  product: OrderPricingProduct,
  color: string,
  size: string
): {
  found: boolean
  sizeFound: boolean
  sizeAvailable: boolean
  stock: number | null
} {
  const variant = findVariant(product, color)
  if (!variant) {
    return {
      found: false,
      sizeFound: false,
      sizeAvailable: false,
      stock: null,
    }
  }

  const sizeObj = variant.sizes.find(
    (entry) => normalizeOption(entry.size) === normalizeOption(size)
  )

  if (!sizeObj) {
    return {
      found: true,
      sizeFound: false,
      sizeAvailable: false,
      stock: null,
    }
  }

  // `stock` ausente significa que la variante viene de un catálogo anterior
  // al control de existencias: no se puede limitar una cantidad numérica.
  const stock =
    typeof sizeObj.stock === 'number'
      ? Math.max(0, Math.floor(sizeObj.stock))
      : null

  return {
    found: true,
    sizeFound: true,
    sizeAvailable: sizeObj.available,
    stock,
  }
}

/**
 * Valida disponibilidad por variante cuando la tienda controla existencias.
 * Devuelve mensajes listos para mostrarse en español.
 */
export function validateOrderStock(
  rawLines: OrderPricingLine[],
  config: OrderPricingStoreConfig
): StockValidationResult {
  const issues: StockValidationIssue[] = []
  const option1Label = config.option1Label?.trim() || 'Color'
  const option2Label = config.option2Label?.trim() || 'Talla'

  // Agrupamos por variante para que dos líneas de la misma talla no puedan
  // pasar la validación por separado.
  const grouped = new Map<
    string,
    { line: OrderPricingLine; requested: number }
  >()

  for (const line of rawLines) {
    const quantity = toPositiveInteger(line.quantity)
    if (quantity <= 0) continue

    const key = `${line.product.id}::${normalizeOption(line.color)}::${normalizeOption(line.size)}`
    const current = grouped.get(key)
    grouped.set(key, {
      line,
      requested: (current?.requested || 0) + quantity,
    })
  }

  for (const { line, requested } of grouped.values()) {
    const { product } = line

    if (product.isActive === false) {
      issues.push({
        productId: product.id,
        productName: product.name,
        color: line.color,
        size: line.size,
        requested,
        available: 0,
        message: `El producto "${product.name}" ya no está disponible.`,
      })
      continue
    }

    if (!config.trackStock || product.trackStock === false) continue

    const variantStock = getAvailableVariantStock(
      product,
      line.color,
      line.size
    )

    if (!variantStock.found) {
      issues.push({
        productId: product.id,
        productName: product.name,
        color: line.color,
        size: line.size,
        requested,
        available: 0,
        message: `No encontramos ${option1Label.toLowerCase()} "${line.color}" para ${product.name}.`,
      })
      continue
    }

    if (!variantStock.sizeFound || !variantStock.sizeAvailable) {
      issues.push({
        productId: product.id,
        productName: product.name,
        color: line.color,
        size: line.size,
        requested,
        available: variantStock.stock ?? 0,
        message: `La opción ${option1Label.toLowerCase()} "${line.color}" / ${option2Label.toLowerCase()} "${line.size}" de ${product.name} no está disponible.`,
      })
      continue
    }

    // Solo las variantes con una cantidad numérica se pueden limitar.
    if (variantStock.stock === null) continue

    if (variantStock.stock <= 0) {
      issues.push({
        productId: product.id,
        productName: product.name,
        color: line.color,
        size: line.size,
        requested,
        available: 0,
        message: `No hay existencias de ${product.name} (${line.color} / ${line.size}).`,
      })
      continue
    }

    if (requested > variantStock.stock) {
      issues.push({
        productId: product.id,
        productName: product.name,
        color: line.color,
        size: line.size,
        requested,
        available: variantStock.stock,
        message: `Solo quedan ${variantStock.stock} ${
          variantStock.stock === 1 ? 'pieza' : 'piezas'
        } de ${product.name} (${line.color} / ${line.size}).`,
      })
    }
  }

  return {
    valid: issues.length === 0,
    errors: issues.map((issue) => issue.message),
    issues,
  }
}

/** Convierte el resultado evaluado al arreglo que persiste Prisma. */
export function buildOrderItemsForPersistence(
  items: EvaluatedOrderItem[]
): NormalizedOrderItem[] {
  return items.map((item) => ({
    productId: item.productId,
    productName: item.productName,
    color: item.color,
    size: item.size,
    quantity: item.quantity,
    unitPrice: roundCurrency(item.appliedUnitPrice + item.addonsUnitTotal),
    selectedAddons: item.selectedAddons,
    addonsTotal: item.addonsTotal,
  }))
}

/**
 * Punto de entrada único para las acciones de venta:
 * 1. Resuelve productos reales (nunca confía en precios del cliente).
 * 2. Agrupa variantes repetidas.
 * 3. Valida stock.
 * 4. Recalcula precios y devuelve las partidas normalizadas.
 */
export function prepareOrderPricing(input: {
  items: Array<{
    productId?: string | null
    productName?: string
    color: string
    size: string
    quantity: number
    selectedAddons?: Array<{ id: string }>
  }>
  products: OrderPricingProduct[]
  store: OrderPricingStoreConfig
}): PrepareOrderResult {
  const productMap = new Map(input.products.map((product) => [product.id, product]))
  const merged = new Map<
    string,
    {
      product: OrderPricingProduct
      color: string
      size: string
      quantity: number
      selectedAddons: SelectedAddonSnapshot[]
    }
  >()

  for (const item of input.items) {
    const quantity = toPositiveInteger(item.quantity)
    if (quantity <= 0) {
      return {
        success: false,
        error: 'La cantidad mínima por artículo es 1.',
      }
    }

    const product = item.productId ? productMap.get(item.productId) : undefined
    if (!product) {
      return {
        success: false,
        error: `El producto "${
          item.productName?.trim() || 'seleccionado'
        }" ya no está disponible en tu tienda.`,
      }
    }

    const color = item.color.trim()
    const size = item.size.trim()
    if (!color || !size) {
      return {
        success: false,
        error: `Selecciona todas las opciones de ${product.name} antes de continuar.`,
      }
    }

    const resolvedAddons = resolveAddonSnapshots(
      product.addons ?? [],
      item.selectedAddons,
      product.name
    )
    if (!resolvedAddons.ok) {
      return { success: false, error: resolvedAddons.error }
    }

    const key = `${product.id}::${normalizeOption(color)}::${normalizeOption(
      size
    )}::${getAddonsKey(resolvedAddons.addons)}`
    const current = merged.get(key)
    merged.set(key, {
      product,
      color,
      size,
      quantity: (current?.quantity || 0) + quantity,
      selectedAddons: resolvedAddons.addons,
    })
  }

  const lines: OrderPricingLine[] = Array.from(merged.values())

  if (lines.length === 0) {
    return { success: false, error: 'El carrito está vacío.' }
  }

  const stock = validateOrderStock(lines, input.store)
  if (!stock.valid) {
    return { success: false, error: stock.errors[0] }
  }

  const pricing = calculateOrderPricing(lines, input.store)

  return {
    success: true,
    pricing,
    items: buildOrderItemsForPersistence(pricing.items),
  }
}
