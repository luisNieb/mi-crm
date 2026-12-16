import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import {
  getPaymentMethodLabel,
  type PaymentMethod,
} from './payment-method'

export interface SalesExportOrder {
  folio: number
  customerName: string
  source?: 'CATALOG' | 'POS'
  paymentMethod?: PaymentMethod
  fulfillmentType?: 'PICKUP' | 'DELIVERY'
  couponCode?: string | null
  discountAmount?: number
  deliveryFee?: number
  tableName?: string | null
  tipAmount?: number
  totalAmount: number
  confirmedAt?: string | null
  createdAt: string
  items: Array<{
    productName: string
    color: string
    size: string
    quantity: number
    unitPrice: number
    selectedAddons?: Array<{
      id: string
      name?: string
      price?: number
    }>
  }>
}

const CSV_HEADERS = [
  'Folio',
  'Fecha y Hora (MX)',
  'Canal',
  'Mesa',
  'Entrega',
  'Cliente',
  'Metodo de Pago',
  'Cupon',
  'Subtotal',
  'Descuento',
  'Envio',
  'Propina',
  'Total',
  'Productos',
] as const

const mexicoDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MEXICO_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function formatMexicoDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const parts = mexicoDateTimeFormatter.formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''

  const day = pick('day')
  const month = pick('month')
  const year = pick('year')
  const hour = pick('hour')
  const minute = pick('minute')

  return `${day}/${month}/${year} ${hour}:${minute}`
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? '')
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

/**
 * Construye un CSV contable (UTF-8 con BOM) de las ventas proporcionadas.
 * Función pura: no accede a DOM ni a red para facilitar pruebas y reutilización.
 */
export function buildSalesCsv(orders: SalesExportOrder[]): string {
  const lines: string[] = [CSV_HEADERS.join(',')]

  for (const order of orders) {
    const total = Number.isFinite(order.totalAmount) ? order.totalAmount : 0
    const discount = Number.isFinite(order.discountAmount)
      ? order.discountAmount ?? 0
      : 0
    const shipping = Number.isFinite(order.deliveryFee)
      ? order.deliveryFee ?? 0
      : 0
    const tip = Number.isFinite(order.tipAmount)
      ? order.tipAmount ?? 0
      : 0
    const subtotal = Math.max(
      0,
      roundCurrency(total + discount - shipping - tip)
    )
    const products = order.items
      .map((item) => {
        const addons = (item.selectedAddons ?? [])
          .map(
            (addon) =>
              `+${addon.name ?? 'Extra'} ($${Number(addon.price ?? 0).toFixed(2)})`
          )
          .join(', ')
        return `${item.quantity}x ${item.productName} (${item.color}/${item.size})${
          addons ? ` [Extras: ${addons}]` : ''
        }`
      })
      .join('; ')

    const row = [
      order.folio,
      formatMexicoDateTime(order.confirmedAt ?? order.createdAt),
      order.source === 'POS' ? 'POS' : 'Catálogo',
      order.tableName ?? '',
      order.fulfillmentType === 'DELIVERY'
        ? 'A domicilio'
        : 'Recoger en tienda',
      order.customerName,
      getPaymentMethodLabel(order.paymentMethod),
      order.couponCode ?? '',
      subtotal.toFixed(2),
      discount.toFixed(2),
      shipping.toFixed(2),
      tip.toFixed(2),
      total.toFixed(2),
      products,
    ]

    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','))
  }

  return `\uFEFF${lines.join('\n')}`
}
