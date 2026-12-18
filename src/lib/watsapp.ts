import { BusinessType, WholesaleRuleType } from '../generated/prisma'
import {
  getEffectiveBasePrice,
  resolveUnitPrice,
} from '@/src/lib/pricing'
import {
  formatSelectedAddonsInline,
  getAddonsUnitTotal,
  roundAddonMoney,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'

export interface CartItem {
  productId: string
  productName: string
  color: string
  size: string
  quantity: number
  retailPrice: number
  wholesalePrice: number
  /** Precio específico opcional de la variante/talla elegida. */
  variantPriceOverride?: number | null
  /** Piezas máximas disponibles de esta talla (solo si la tienda controla existencias). */
  maxStock?: number
  /** Snapshot de extras seleccionados para esta línea. */
  selectedAddons?: SelectedAddonSnapshot[]
}

export interface StoreWholesaleConfig {
  storeName: string
  businessType: BusinessType
  whatsappNumber: string | null
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount: number | null
  option1Label?: string // Ej. "Color" o "Base / Temperatura"
  option2Label?: string // Ej. "Talla", "Tamaño" o "Medida"
  retailPriceLabel: string
  wholesalePriceLabel: string
  enableOrderNotes: boolean
}

export interface EvaluatedCartItem extends CartItem {
  /** Precio unitario base (menudeo/mayoreo/variante), sin extras. */
  appliedUnitPrice: number
  /** Suma de extras seleccionados por unidad. */
  addonsUnitTotal: number
  /** Total de extras de toda la línea (por unidad × cantidad). */
  addonsTotal: number
  isWholesaleItem: boolean
  /** (precio unitario aplicado + extras) × cantidad */
  subtotal: number
}

export interface CartSummary {
  items: EvaluatedCartItem[]
  totalPieces: number
  retailSubtotal: number
  finalTotal: number
  totalSavings: number
  isWholesaleUnlocked: boolean
  progressMessage: string
}

/**
 * Evalúa el carrito aplicando la regla de volumen/mayoreo de la tienda:
 * - MIN_PIECES: Desbloquea tarifa de volumen en todo el carrito si suma >= N unidades surtidas.
 * - PER_MODEL: Desbloquea tarifa de volumen por producto si la suma de ese mismo productId >= N.
 * - MIN_AMOUNT: Desbloquea tarifa de volumen en todo el carrito si el subtotal base >= $X MXN.
 */
export function evaluateCartWholesale(
  rawItems: CartItem[],
  config: StoreWholesaleConfig
): CartSummary {
  const validItems = rawItems.filter((item) => item.quantity > 0)

  const totalPieces = validItems.reduce((sum, item) => sum + item.quantity, 0)
  const retailSubtotal = roundAddonMoney(
    validItems.reduce(
      (sum, item) =>
        sum +
        (getEffectiveBasePrice(item.retailPrice, item.variantPriceOverride) +
          getAddonsUnitTotal(item.selectedAddons)) *
          item.quantity,
      0
    )
  )

  const wholesaleLabel = config.wholesalePriceLabel || 'Mayoreo'
  const wholesaleLabelLower = wholesaleLabel.toLowerCase()
  const isFood = config.businessType === 'FOOD'
  const unitSingular = isFood ? 'producto más' : 'pieza más'
  const unitPlural = isFood ? 'productos más' : 'piezas más'
  const unitTotalLabel = isFood ? 'productos' : 'piezas'

  // Agrupamos unidades por producto (productId) para evaluar la regla PER_MODEL
  const piecesByModel = validItems.reduce<Record<string, number>>((acc, item) => {
    acc[item.productId] = (acc[item.productId] || 0) + item.quantity
    return acc
  }, {})

  let globalWholesale = false
  let progressMessage = ''

  if (config.wholesaleRuleType === 'MIN_PIECES') {
    const min = Math.max(1, config.wholesaleMinPieces)
    globalWholesale = totalPieces >= min
    const missing = min - totalPieces
    progressMessage = globalWholesale
      ? `¡Precio ${wholesaleLabelLower} activado! (${totalPieces} ${unitTotalLabel})`
      : `Agrega ${missing} ${missing === 1 ? unitSingular : unitPlural} para activar precio ${wholesaleLabelLower}`
  } else if (config.wholesaleRuleType === 'MIN_AMOUNT') {
    const minAmount = Number(config.wholesaleMinAmount ?? 0)
    globalWholesale = retailSubtotal >= minAmount
    const missing = Math.max(0, minAmount - retailSubtotal)
    progressMessage = globalWholesale
      ? `¡Precio ${wholesaleLabelLower} activado! (Compra mayor a $${minAmount.toLocaleString('es-MX')})`
      : `Agrega $${missing.toLocaleString('es-MX')} MXN más para activar precio ${wholesaleLabelLower}`
  } else if (config.wholesaleRuleType === 'PER_MODEL') {
    const minPerModel = Math.max(1, config.wholesaleMinPieces)
    const hasAnyWholesaleModel = Object.values(piecesByModel).some(
      (qty) => qty >= minPerModel
    )
    globalWholesale = hasAnyWholesaleModel
    progressMessage = hasAnyWholesaleModel
      ? `Tarifa ${wholesaleLabelLower} activa en productos con ${minPerModel}+ ${unitTotalLabel}`
      : `Lleva ${minPerModel} ${unitTotalLabel} de un mismo producto para precio ${wholesaleLabelLower}`
  }

  const evaluatedItems: EvaluatedCartItem[] = validItems.map((item) => {
    const qualifiesByRule =
      config.wholesaleRuleType === 'PER_MODEL'
        ? (piecesByModel[item.productId] || 0) >= Math.max(1, config.wholesaleMinPieces)
        : globalWholesale

    const { unitPrice, isWholesale } = resolveUnitPrice({
      basePrice: item.retailPrice,
      wholesalePrice: item.wholesalePrice,
      quantity: item.quantity,
      variantPriceOverride: item.variantPriceOverride,
      qualifiesWholesale: qualifiesByRule,
    })
    const addonsUnitTotal = getAddonsUnitTotal(item.selectedAddons)

    return {
      ...item,
      appliedUnitPrice: unitPrice,
      addonsUnitTotal,
      addonsTotal: roundAddonMoney(addonsUnitTotal * item.quantity),
      isWholesaleItem: isWholesale,
      subtotal: roundAddonMoney(
        (unitPrice + addonsUnitTotal) * item.quantity
      ),
    }
  })

  const finalTotal = roundAddonMoney(
    evaluatedItems.reduce((sum, item) => sum + item.subtotal, 0)
  )
  const totalSavings = roundAddonMoney(Math.max(0, retailSubtotal - finalTotal))

  return {
    items: evaluatedItems,
    totalPieces,
    retailSubtotal,
    finalTotal,
    totalSavings,
    isWholesaleUnlocked: globalWholesale,
    progressMessage,
  }
}

/**
 * Normaliza el teléfono a formato internacional requerido por wa.me (sin +, espacios ni guiones)
 */
export function sanitizeWhatsAppNumber(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length === 10) return `521${digits}`
  return digits
}

/**
 * Construye una URL segura de chat directo a WhatsApp para atención o fallback,
 * devolviendo `null` cuando no hay un teléfono válido configurado.
 */
export function buildWhatsAppChatUrl(
  phone: string | null | undefined,
  message?: string
): string | null {
  const cleanPhone = sanitizeWhatsAppNumber(phone)
  if (!cleanPhone || cleanPhone.length < 10) return null

  const trimmed = message?.trim()
  if (!trimmed) {
    return `https://wa.me/${cleanPhone}`
  }
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(trimmed)}`
}

function formatMXN(amount: number): string {
  return `$${amount.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Construye el texto estructurado del pedido y devuelve la URL lista para abrir WhatsApp
 */
export function buildWhatsAppOrderUrl(
  rawItems: CartItem[],
  config: StoreWholesaleConfig,
  customerNote?: string
): { url: string; messageText: string; summary: CartSummary } {
  const summary = evaluateCartWholesale(rawItems, config)
  const cleanPhone = sanitizeWhatsAppNumber(config.whatsappNumber)

  const opt1 = config.option1Label || 'Color'
  const opt2 = config.option2Label || 'Talla'
  const retailLabel = config.retailPriceLabel || 'Menudeo'
  const wholesaleLabel = config.wholesalePriceLabel || 'Mayoreo'
  const isFood = config.businessType === 'FOOD'

  const lines: string[] = [
    `Hola *${config.storeName}*, quiero hacer el siguiente pedido desde su catálogo:`,
    '',
  ]

  summary.items.forEach((item, index) => {
    const priceTag = item.isWholesaleItem ? wholesaleLabel : retailLabel
    const addonLabel = formatSelectedAddonsInline(item.selectedAddons)
    lines.push(
      `*${index + 1}. ${item.productName}*`,
      `   • ${opt1}: ${item.color} | ${opt2}: ${item.size}`,
      ...(addonLabel ? [`   • Extras: ${addonLabel}`] : []),
      `   • Cant: ${item.quantity} x ${formatMXN(
        item.appliedUnitPrice + item.addonsUnitTotal
      )}${item.addonsUnitTotal > 0 ? ` (base ${formatMXN(item.appliedUnitPrice)} + extras)` : ''} (${priceTag}) = *${formatMXN(item.subtotal)}*`
    )
  })

  lines.push('', '────────────────────')
  lines.push(`*Total de ${isFood ? 'productos' : 'piezas'}:* ${summary.totalPieces}`)

  if (summary.totalSavings > 0) {
    lines.push(
      `*Ahorro (${wholesaleLabel.toLowerCase()}):* -${formatMXN(summary.totalSavings)}`
    )
  }

  lines.push(`*TOTAL ESTIMADO: ${formatMXN(summary.finalTotal)} MXN*`)

  if (customerNote && customerNote.trim().length > 0) {
    lines.push('', `*Nota del cliente:* ${customerNote.trim()}`)
  }

  lines.push(
    '',
    isFood
      ? '¿Me confirman tiempo de preparación y datos para recoger o pagar?'
      : '¿Me confirman existencia y datos para el envío/pago?'
  )

  const messageText = lines.join('\n')
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`

  return {
    url,
    messageText,
    summary,
  }
}