import type { BusinessType } from '@/src/generated/prisma'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import { getStoreLabels, resolvePriceLabels } from '@/src/lib/store-labels'
import {
  getPaymentMethodLabel,
  type PaymentMethod,
} from '@/src/modules/orders/payment-method'
import {
  formatTicketFolio,
  roundTicketMoney,
} from './ticket.formatters'
import type {
  ComandaTicketData,
  ComandaTicketItem,
  PrecheckTicketData,
  PrecheckTicketItem,
  SaleTicketData,
  SaleTicketItem,
  ShiftReportMovement,
  ShiftReportTicketData,
  StoreTicketSettings,
  TicketAddon,
  TicketChannel,
  TicketPaperWidth,
} from './ticket.types'

type DateLike = Date | string
type NumericLike = number | string | { toString(): string }

export interface StoreTicketSettingsSource {
  name: string
  logoUrl?: string | null
  address?: string | null
  whatsappNumber?: string | null
  businessType?: BusinessType | null
  option1Label?: string | null
  option2Label?: string | null
  retailPriceLabel?: string | null
  wholesalePriceLabel?: string | null
  primaryColor?: string | null
  brandColor?: string | null
  ticketPaperWidth?: string | null
  ticketFooterMessage?: string | null
  showLogoOnTicket?: boolean | null
}

export interface TicketOrderItemSource {
  id?: string
  productName: string
  color?: string | null
  size?: string | null
  quantity: number
  unitPrice: NumericLike
  selectedAddons?: unknown
  addonsTotal?: NumericLike | null
}

export interface TicketOrderSource {
  id?: string | null
  folio: number
  customerName: string
  customerPhone?: string | null
  status?: 'PENDING' | 'PREPARING' | 'COMPLETED' | 'CANCELLED' | string | null
  source?: 'CATALOG' | 'POS' | string | null
  paymentMethod?: 'CASH' | 'TRANSFER' | 'CARD' | string | null
  isWholesale?: boolean | null
  totalAmount: NumericLike
  discountAmount?: NumericLike | null
  couponCode?: string | null
  deliveryFee?: NumericLike | null
  tipAmount?: NumericLike | null
  cashReceived?: NumericLike | null
  changeGiven?: NumericLike | null
  notes?: string | null
  tableSessionId?: string | null
  tableName?: string | null
  fulfillmentType?: 'PICKUP' | 'DELIVERY' | string | null
  deliveryRecipient?: string | null
  deliveryPhone?: string | null
  deliveryStreet?: string | null
  deliveryCity?: string | null
  deliveryReferences?: string | null
  createdAt: DateLike
  confirmedAt?: DateLike | null
  items: TicketOrderItemSource[]
}

export interface TablePrecheckItemSource {
  id?: string
  productName: string
  variantLabel?: string | null
  quantity: number
  paidQuantity?: number | null
  unitPrice: NumericLike
  selectedAddons?: unknown
  addonsTotal?: NumericLike | null
  roundNumber?: number | null
  notes?: string | null
  status?: string | null
}

export interface TablePrecheckSessionSource {
  id: string
  guestName?: string | null
  guestsCount?: number | null
  openedByName?: string | null
  openedAt: DateLike
  notes?: string | null
  items: TablePrecheckItemSource[]
}

export interface CashShiftReportSource {
  id: string
  status: 'OPEN' | 'CLOSED'
  openingAmount: number
  openedAt: DateLike
  closedAt?: DateLike | null
  notes?: string | null
  movements?: Array<{
    type: 'IN' | 'OUT'
    amount: number
    reason?: string | null
    createdAt?: DateLike | null
  }>
  summary: {
    openingAmount: number
    cashSalesTotal: number
    transferSalesTotal: number
    cardSalesTotal: number
    cashInTotal: number
    cashOutTotal: number
    expectedCash: number
    countedCash: number | null
    difference: number | null
  }
}

export function normalizeTicketPaperWidth(
  value: string | null | undefined
): TicketPaperWidth {
  return value === '58mm' ? '58mm' : '80mm'
}

function toNumber(value: NumericLike | null | undefined): number {
  if (value === null || value === undefined) return 0
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : Number(value.toString())
  return Number.isFinite(parsed) ? parsed : 0
}

function toNullableNumber(
  value: NumericLike | null | undefined
): number | null {
  if (value === null || value === undefined) return null
  return toNumber(value)
}

function toIsoString(value: DateLike | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function toRequiredIsoString(
  value: DateLike | null | undefined,
  fallback: string
): string {
  return toIsoString(value) ?? fallback
}

function mapAddons(raw: unknown): TicketAddon[] {
  return parseSelectedAddonsSnapshot(raw).map((addon) => ({
    id: addon.id,
    name: addon.name,
    price: roundTicketMoney(addon.price),
  }))
}

function resolveChannel(order: TicketOrderSource): {
  channel: TicketChannel
  channelLabel: string
} {
  const tableName = order.tableName?.trim()
  if (tableName) {
    const label = /^mesa\b/i.test(tableName) ? tableName : `Mesa ${tableName}`
    return { channel: 'TABLE', channelLabel: label }
  }
  if (order.source === 'CATALOG') {
    return { channel: 'WEB', channelLabel: 'Pedido Web' }
  }
  return { channel: 'COUNTER', channelLabel: 'Mostrador' }
}

function resolveStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case 'PREPARING':
      return 'Por preparar'
    case 'PENDING':
      return 'Pendiente'
    case 'CANCELLED':
      return 'Cancelado'
    case 'COMPLETED':
    default:
      return 'Pagado'
  }
}

function resolvePaymentMethod(
  value: string | null | undefined
): PaymentMethod | null {
  return value === 'CASH' || value === 'TRANSFER' || value === 'CARD'
    ? value
    : null
}

export function mapStoreToTicketSettings(
  store: StoreTicketSettingsSource
): StoreTicketSettings {
  const labels = getStoreLabels({
    businessType: store.businessType ?? undefined,
    option1Label: store.option1Label,
    option2Label: store.option2Label,
    retailPriceLabel: store.retailPriceLabel,
    wholesalePriceLabel: store.wholesalePriceLabel,
  })
  const priceLabels = resolvePriceLabels({
    businessType: store.businessType ?? undefined,
    retailPriceLabel: store.retailPriceLabel,
    wholesalePriceLabel: store.wholesalePriceLabel,
  })

  return {
    name: store.name,
    logoUrl: store.logoUrl?.trim() || null,
    address: store.address?.trim() || null,
    whatsappNumber: store.whatsappNumber?.trim() || null,
    businessType: store.businessType ?? null,
    option1Label: labels.opt1,
    option2Label: labels.opt2,
    retailPriceLabel: priceLabels.retailPriceLabel,
    wholesalePriceLabel: priceLabels.wholesalePriceLabel,
    brandColor: store.brandColor || store.primaryColor || '#111827',
    ticketPaperWidth: normalizeTicketPaperWidth(store.ticketPaperWidth),
    ticketFooterMessage: store.ticketFooterMessage?.trim() || null,
    showLogoOnTicket: store.showLogoOnTicket !== false,
  }
}

export function mapOrderToSaleTicket(
  order: TicketOrderSource,
  now: Date = new Date()
): SaleTicketData {
  const fallbackIso = now.toISOString()
  const createdAt = toRequiredIsoString(order.createdAt, fallbackIso)
  const confirmedAt = toIsoString(order.confirmedAt)
  const channel = resolveChannel(order)
  const paymentMethod = resolvePaymentMethod(order.paymentMethod)
  const tableName = order.tableName?.trim() || null

  const items: SaleTicketItem[] = order.items.map((item) => {
    const quantity = Math.max(0, Math.floor(item.quantity || 0))
    const unitPrice = roundTicketMoney(toNumber(item.unitPrice))
    const selectedAddons = mapAddons(item.selectedAddons)
    return {
      id: item.id,
      productName: item.productName,
      color: item.color || 'Único',
      size: item.size || 'Única',
      quantity,
      unitPrice,
      selectedAddons,
      addonsTotal: roundTicketMoney(toNumber(item.addonsTotal)),
      lineTotal: roundTicketMoney(unitPrice * quantity),
    }
  })

  const subtotal = roundTicketMoney(
    items.reduce((sum, item) => sum + item.lineTotal, 0)
  )
  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0)

  return {
    kind: 'SALE',
    orderId: order.id ?? null,
    folio: order.folio,
    folioLabel: formatTicketFolio(order.folio),
    createdAt,
    confirmedAt,
    channel: channel.channel,
    channelLabel: channel.channelLabel,
    tableName,
    customerName: order.customerName?.trim() || 'Venta en mostrador',
    customerPhone: order.customerPhone?.trim() || null,
    status: order.status ?? 'COMPLETED',
    statusLabel: resolveStatusLabel(order.status),
    isWholesale: Boolean(order.isWholesale),
    items,
    totalPieces,
    subtotal,
    discountAmount: roundTicketMoney(toNumber(order.discountAmount)),
    couponCode: order.couponCode?.trim() || null,
    deliveryFee: roundTicketMoney(toNumber(order.deliveryFee)),
    tipAmount: roundTicketMoney(toNumber(order.tipAmount)),
    totalAmount: roundTicketMoney(toNumber(order.totalAmount)),
    paymentMethod,
    paymentMethodLabel: paymentMethod
      ? getPaymentMethodLabel(paymentMethod)
      : 'Sin especificar',
    cashReceived: toNullableNumber(order.cashReceived),
    changeGiven: toNullableNumber(order.changeGiven),
    notes: order.notes?.trim() || null,
    fulfillmentType:
      order.fulfillmentType === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
    deliveryRecipient: order.deliveryRecipient?.trim() || null,
    deliveryPhone: order.deliveryPhone?.trim() || null,
    deliveryStreet: order.deliveryStreet?.trim() || null,
    deliveryCity: order.deliveryCity?.trim() || null,
    deliveryReferences: order.deliveryReferences?.trim() || null,
  }
}

export function mapOrderToComandaTicket(
  order: TicketOrderSource,
  now: Date = new Date()
): ComandaTicketData {
  const fallbackIso = now.toISOString()
  const createdAt = toRequiredIsoString(order.createdAt, fallbackIso)
  const channel = resolveChannel(order)
  const tableName = order.tableName?.trim() || null

  const items: ComandaTicketItem[] = order.items.map((item) => ({
    id: item.id,
    productName: item.productName,
    color: item.color || 'Único',
    size: item.size || 'Única',
    quantity: Math.max(0, Math.floor(item.quantity || 0)),
    selectedAddons: mapAddons(item.selectedAddons),
    notes: null,
  }))

  return {
    kind: 'COMANDA',
    orderId: order.id ?? null,
    folio: order.folio,
    folioLabel: formatTicketFolio(order.folio),
    createdAt,
    channel: channel.channel,
    channelLabel: channel.channelLabel,
    tableName,
    customerName: order.customerName?.trim() || 'Venta en mostrador',
    status: order.status ?? 'PREPARING',
    statusLabel: resolveStatusLabel(order.status),
    items,
    notes: order.notes?.trim() || null,
    totalPieces: items.reduce((sum, item) => sum + item.quantity, 0),
  }
}

export function mapTableSessionToPrecheck(
  session: TablePrecheckSessionSource,
  tableName: string,
  now: Date = new Date()
): PrecheckTicketData {
  const items: PrecheckTicketItem[] = []
  for (const item of session.items) {
    if (item.status === 'CANCELLED') continue
    const quantity = Math.max(
      0,
      Math.floor(item.quantity || 0) - Math.floor(item.paidQuantity ?? 0)
    )
    if (quantity <= 0) continue
    const unitPrice = roundTicketMoney(toNumber(item.unitPrice))
    items.push({
      id: item.id,
      productName: item.productName,
      variantLabel: item.variantLabel?.trim() || null,
      quantity,
      unitPrice,
      selectedAddons: mapAddons(item.selectedAddons),
      addonsTotal: roundTicketMoney(toNumber(item.addonsTotal)),
      lineTotal: roundTicketMoney(unitPrice * quantity),
      roundNumber: Math.max(1, Math.floor(item.roundNumber ?? 1)),
      notes: item.notes?.trim() || null,
    })
  }

  const subtotal = roundTicketMoney(
    items.reduce((sum, item) => sum + item.lineTotal, 0)
  )
  const total = subtotal
  const suggestedTips =
    subtotal > 0
      ? [10, 15].map((percent) => {
          const amount = roundTicketMoney(subtotal * (percent / 100))
          return {
            percent,
            amount,
            total: roundTicketMoney(total + amount),
          }
        })
      : []

  return {
    kind: 'PRECHECK',
    tableName: tableName?.trim() || 'Mesa',
    guestName: session.guestName?.trim() || null,
    guestsCount: Math.max(1, Math.floor(session.guestsCount ?? 1)),
    openedByName: session.openedByName?.trim() || null,
    openedAt: toRequiredIsoString(session.openedAt, now.toISOString()),
    generatedAt: now.toISOString(),
    items,
    subtotal,
    total,
    suggestedTips,
    note: 'Precuenta informativa. No válido como comprobante de pago.',
  }
}

export function mapCashShiftToShiftReport(
  shift: CashShiftReportSource,
  now: Date = new Date()
): ShiftReportTicketData {
  const summary = shift.summary
  const isLive = shift.status === 'OPEN'
  const movements: ShiftReportMovement[] = (shift.movements ?? []).map(
    (movement) => ({
      type: movement.type,
      amount: roundTicketMoney(toNumber(movement.amount)),
      reason: movement.reason?.trim() || 'Movimiento de efectivo',
      createdAt: toRequiredIsoString(movement.createdAt, now.toISOString()),
    })
  )

  return {
    kind: 'SHIFT_REPORT',
    reportType: isLive ? 'X' : 'Z',
    isLive,
    shiftId: shift.id,
    openedAt: toRequiredIsoString(shift.openedAt, now.toISOString()),
    closedAt: toIsoString(shift.closedAt),
    generatedAt: now.toISOString(),
    openingAmount: roundTicketMoney(
      toNumber(summary.openingAmount ?? shift.openingAmount)
    ),
    cashSalesTotal: roundTicketMoney(toNumber(summary.cashSalesTotal)),
    transferSalesTotal: roundTicketMoney(
      toNumber(summary.transferSalesTotal)
    ),
    cardSalesTotal: roundTicketMoney(toNumber(summary.cardSalesTotal)),
    totalSales: roundTicketMoney(
      toNumber(summary.cashSalesTotal) +
        toNumber(summary.transferSalesTotal) +
        toNumber(summary.cardSalesTotal)
    ),
    cashInTotal: roundTicketMoney(toNumber(summary.cashInTotal)),
    cashOutTotal: roundTicketMoney(toNumber(summary.cashOutTotal)),
    expectedCash: roundTicketMoney(toNumber(summary.expectedCash)),
    countedCash:
      summary.countedCash === null || summary.countedCash === undefined
        ? null
        : roundTicketMoney(toNumber(summary.countedCash)),
    difference:
      summary.difference === null || summary.difference === undefined
        ? null
        : roundTicketMoney(toNumber(summary.difference)),
    movements,
    notes: shift.notes?.trim() || null,
  }
}
