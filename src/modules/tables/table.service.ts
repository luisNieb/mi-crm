import {
  MEXICO_TIME_ZONE,
  getMexicoDateKey,
} from '@/src/lib/date-mx'
import {
  getAddonsUnitTotal,
  parseSelectedAddonsSnapshot,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'
import { validateAndCalculateCoupon } from '@/src/modules/coupons/coupon.calculations'
import type { CouponForCalculation } from '@/src/modules/coupons/coupon.types'
import type {
  TableBoardTable,
  TableSessionDTO,
  TableSessionItemDTO,
} from './table.types'

export interface TableBoardSummary {
  available: number
  occupied: number
  billRequested: number
  activeConsumptionTotal: number
}

export interface SessionRoundGroup {
  roundNumber: number
  items: TableSessionItemDTO[]
  subtotal: number
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Unidades pendientes de cobrar de una partida activa. */
export function getTableItemPendingQuantity(item: {
  quantity: number
  paidQuantity?: number
  status?: string
}): number {
  if (item.status === 'CANCELLED') return 0
  const paid = Math.max(0, Math.floor(item.paidQuantity ?? 0))
  return Math.max(0, Math.max(0, Math.floor(item.quantity)) - paid)
}

/** Suma el saldo pendiente de las partidas activas (excluye canceladas y pagadas). */
export function calculateSessionTotal(
  items: Array<{
    quantity: number
    paidQuantity?: number
    unitPrice: number
    status: string
  }>
): number {
  return roundCurrency(
    items.reduce((total, item) => {
      if (item.status === 'CANCELLED') return total
      const pending = getTableItemPendingQuantity(item)
      return total + pending * Math.max(0, item.unitPrice)
    }, 0)
  )
}

/** Agrupa las partidas por ronda y calcula el subtotal de cada ronda. */
export function groupSessionItemsByRound(
  items: TableSessionItemDTO[]
): SessionRoundGroup[] {
  const groups = new Map<number, TableSessionItemDTO[]>()

  for (const item of items) {
    const round = groups.get(item.roundNumber) ?? []
    round.push(item)
    groups.set(item.roundNumber, round)
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a - b)
    .map(([roundNumber, roundItems]) => ({
      roundNumber,
      items: roundItems,
      subtotal: calculateSessionTotal(roundItems),
    }))
}

export function calculateTableBoardSummary(
  tables: TableBoardTable[]
): TableBoardSummary {
  let available = 0
  let occupied = 0
  let billRequested = 0
  let activeConsumptionTotal = 0

  for (const table of tables) {
    if (table.status === 'AVAILABLE' && !table.session) {
      available += 1
    } else if (table.status === 'OCCUPIED') {
      occupied += 1
    } else if (table.status === 'BILL_REQUESTED') {
      billRequested += 1
    }

    if (
      table.session &&
      (table.session.status === 'OPEN' ||
        table.session.status === 'BILL_REQUESTED')
    ) {
      activeConsumptionTotal += table.session.total
    }
  }

  return {
    available,
    occupied,
    billRequested,
    activeConsumptionTotal: roundCurrency(activeConsumptionTotal),
  }
}

export function canTableBeInactive(status: string): boolean {
  return status !== 'OCCUPIED' && status !== 'BILL_REQUESTED'
}

export interface TableCheckoutItemSource {
  id: string
  productId: string
  productName: string
  variantLabel: string | null
  quantity: number
  paidQuantity?: number
  unitPrice: number
  status: string
  selectedAddons?: unknown
  addonsTotal?: unknown
}

export interface TableCheckoutLine {
  itemId: string
  productId: string
  productName: string
  variantLabel: string | null
  quantityToPay: number
  unitPrice: number
  selectedAddons: SelectedAddonSnapshot[]
  addonsTotal: number
  lineTotal: number
}

export type BuildTableCheckoutLinesResult =
  | {
      success: true
      lines: TableCheckoutLine[]
      subtotal: number
    }
  | { success: false; error: string }

/** Resuelve las partidas y cantidades que cubrirá un cobro (completo o dividido). */
export function buildTableCheckoutLines(
  items: TableCheckoutItemSource[],
  mode: 'FULL' | 'SPLIT_ITEMS',
  splitItems: Array<{ itemId: string; quantityToPay: number }> = []
): BuildTableCheckoutLinesResult {
  const activeItems = items.filter((item) => item.status !== 'CANCELLED')

  if (mode === 'FULL') {
    const lines: TableCheckoutLine[] = []
    for (const item of activeItems) {
      const pending = getTableItemPendingQuantity(item)
      if (pending <= 0) continue
      const unitPrice = roundCurrency(Math.max(0, item.unitPrice))
      const selectedAddons = parseSelectedAddonsSnapshot(item.selectedAddons)
      lines.push({
        itemId: item.id,
        productId: item.productId,
        productName: item.productName,
        variantLabel: item.variantLabel,
        quantityToPay: pending,
        unitPrice,
        selectedAddons,
        addonsTotal: roundCurrency(
          getAddonsUnitTotal(selectedAddons) * pending
        ),
        lineTotal: roundCurrency(unitPrice * pending),
      })
    }

    if (lines.length === 0) {
      return {
        success: false,
        error: 'No hay saldo pendiente por cobrar en esta cuenta.',
      }
    }

    return {
      success: true,
      lines,
      subtotal: roundCurrency(
        lines.reduce((sum, line) => sum + line.lineTotal, 0)
      ),
    }
  }

  if (!splitItems || splitItems.length === 0) {
    return {
      success: false,
      error: 'Selecciona al menos una partida para dividir la cuenta.',
    }
  }

  const seen = new Set<string>()
  const lines: TableCheckoutLine[] = []

  for (const selection of splitItems) {
    if (seen.has(selection.itemId)) {
      return {
        success: false,
        error: 'No puedes cobrar dos veces la misma partida en este pago.',
      }
    }
    seen.add(selection.itemId)

    const item = activeItems.find((entry) => entry.id === selection.itemId)
    if (!item) {
      return {
        success: false,
        error:
          'Una de las partidas seleccionadas ya no está disponible o fue cancelada.',
      }
    }

    const pending = getTableItemPendingQuantity(item)
    if (pending <= 0) {
      return {
        success: false,
        error: `La partida "${item.productName}" ya está pagada.`,
      }
    }

    const quantityToPay = Math.floor(selection.quantityToPay)
    if (!Number.isFinite(quantityToPay) || quantityToPay < 1) {
      return {
        success: false,
        error: 'La cantidad a pagar debe ser al menos 1.',
      }
    }
    if (quantityToPay > pending) {
      return {
        success: false,
        error: `La partida "${item.productName}" solo tiene ${pending} ${
          pending === 1 ? 'unidad pendiente' : 'unidades pendientes'
        }.`,
      }
    }

    const unitPrice = roundCurrency(Math.max(0, item.unitPrice))
    const selectedAddons = parseSelectedAddonsSnapshot(item.selectedAddons)
    lines.push({
      itemId: item.id,
      productId: item.productId,
      productName: item.productName,
      variantLabel: item.variantLabel,
      quantityToPay,
      unitPrice,
      selectedAddons,
      addonsTotal: roundCurrency(
        getAddonsUnitTotal(selectedAddons) * quantityToPay
      ),
      lineTotal: roundCurrency(unitPrice * quantityToPay),
    })
  }

  if (lines.length === 0) {
    return {
      success: false,
      error: 'Selecciona al menos una partida para dividir la cuenta.',
    }
  }

  return {
    success: true,
    lines,
    subtotal: roundCurrency(
      lines.reduce((sum, line) => sum + line.lineTotal, 0)
    ),
  }
}

export type TableCheckoutCalculationResult =
  | {
      success: true
      lines: TableCheckoutLine[]
      subtotal: number
      discountAmount: number
      couponCode: string | null
      tipAmount: number
      totalAmount: number
    }
  | { success: false; error: string }

/**
 * Calcula el cobro final: subtotal de partidas seleccionadas, cupón opcional
 * sobre productos, propina y total a registrar en la Order.
 */
export function calculateTableCheckout(input: {
  items: TableCheckoutItemSource[]
  mode: 'FULL' | 'SPLIT_ITEMS'
  splitItems?: Array<{ itemId: string; quantityToPay: number }>
  coupon?: CouponForCalculation | null
  couponCode?: string | null
  tipAmount?: number
  now?: Date
}): TableCheckoutCalculationResult {
  const rawTip = input.tipAmount ?? 0
  if (!Number.isFinite(rawTip) || rawTip < 0) {
    return { success: false, error: 'La propina no puede ser negativa.' }
  }
  const tipAmount = roundCurrency(rawTip)

  const linesResult = buildTableCheckoutLines(
    input.items,
    input.mode,
    input.splitItems ?? []
  )
  if (!linesResult.success) return linesResult

  const normalizedCouponCode =
    input.couponCode?.trim().toUpperCase() || null
  let discountAmount = 0
  let couponCode: string | null = null

  if (normalizedCouponCode) {
    const validation = validateAndCalculateCoupon(
      input.coupon ?? null,
      linesResult.subtotal,
      input.now ?? new Date()
    )
    if (!validation.valid) {
      return { success: false, error: validation.error }
    }
    discountAmount = validation.discountAmount
    couponCode = normalizedCouponCode
  }

  const totalAmount = roundCurrency(
    Math.max(0, linesResult.subtotal - discountAmount) + tipAmount
  )

  return {
    success: true,
    lines: linesResult.lines,
    subtotal: linesResult.subtotal,
    discountAmount,
    couponCode,
    tipAmount,
    totalAmount,
  }
}

/** Separa la etiqueta visual de variante en los campos color/talla de OrderItem. */
export function splitVariantLabel(variantLabel: string | null): {
  color: string
  size: string
} {
  const label = variantLabel?.trim()
  if (!label) return { color: 'Estándar', size: 'Único' }

  const parts = label.split(' · ')
  if (parts.length >= 2) {
    return {
      color: parts[0],
      size: parts.slice(1).join(' · '),
    }
  }
  return { color: label, size: 'Único' }
}

/**
 * Genera las siguientes etiquetas "Mesa N" disponibles.
 * Omite cualquier nombre ya existente y respeta el máximo de 30 por lote.
 */
export function generateNextTableNames(
  existingNames: string[],
  count: number
): string[] {
  const limit = Math.max(0, Math.min(30, Math.floor(count)))
  if (limit === 0) return []

  const taken = new Set(
    existingNames.map((name) => name.trim().toLocaleLowerCase('es-MX'))
  )
  const generated: string[] = []
  let candidate = 1

  while (generated.length < limit && candidate < 100000) {
    const name = `Mesa ${candidate}`
    if (!taken.has(name.toLocaleLowerCase('es-MX'))) {
      generated.push(name)
      taken.add(name.toLocaleLowerCase('es-MX'))
    }
    candidate += 1
  }

  return generated
}

/** Tiempo transcurrido legible (ej. "12 min", "1 h 05 min"). */
export function formatElapsedTime(
  openedAt: string | Date,
  now: number | Date = Date.now()
): string {
  const startMs =
    openedAt instanceof Date ? openedAt.getTime() : new Date(openedAt).getTime()
  const nowMs = now instanceof Date ? now.getTime() : now
  const diffMs = Math.max(0, nowMs - startMs)
  const totalMinutes = Math.floor(diffMs / 60000)

  if (totalMinutes < 1) return 'Menos de 1 min'
  if (totalMinutes < 60) return `${totalMinutes} min`

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${hours} h ${String(minutes).padStart(2, '0')} min`
}

/** Hora de apertura formateada en la zona operativa de México. */
export function formatMexicoTime(openedAt: string | Date): string {
  const date =
    openedAt instanceof Date ? openedAt : new Date(openedAt)
  if (Number.isNaN(date.getTime())) return '--:--'

  return new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

/** Fecha/hora local de México para etiquetas del panel de cuenta. */
export function formatMexicoDateTime(openedAt: string | Date): string {
  const date =
    openedAt instanceof Date ? openedAt : new Date(openedAt)
  if (Number.isNaN(date.getTime())) return ''

  const time = new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)

  return `${getMexicoDateKey(date)} · ${time}`
}

export function serializeSession(
  session: {
    id: string
    storeId: string
    tableId: string
    guestName: string | null
    guestsCount: number
    status: TableSessionDTO['status']
    notes: string | null
    openedByName: string | null
    openedAt: Date
    closedAt: Date | null
    items: Array<{
      id: string
      productId: string
      variantId: string | null
      productName: string
      variantLabel: string | null
      quantity: number
      paidQuantity: number
      unitPrice: number
      selectedAddons?: unknown
      addonsTotal?: unknown
      roundNumber: number
      notes: string | null
      status: TableSessionItemDTO['status']
      createdAt: Date
    }>
  }
): TableSessionDTO {
  const items: TableSessionItemDTO[] = session.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    productName: item.productName,
    variantLabel: item.variantLabel,
    quantity: item.quantity,
    paidQuantity: item.paidQuantity ?? 0,
    unitPrice: item.unitPrice,
    selectedAddons: parseSelectedAddonsSnapshot(item.selectedAddons),
    addonsTotal: Number(item.addonsTotal ?? 0),
    roundNumber: item.roundNumber,
    notes: item.notes,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
  }))

  return {
    id: session.id,
    storeId: session.storeId,
    tableId: session.tableId,
    guestName: session.guestName,
    guestsCount: session.guestsCount,
    status: session.status,
    notes: session.notes,
    openedByName: session.openedByName,
    openedAt: session.openedAt.toISOString(),
    closedAt: session.closedAt ? session.closedAt.toISOString() : null,
    items,
    total: calculateSessionTotal(items),
  }
}
