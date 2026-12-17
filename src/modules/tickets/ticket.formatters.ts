import { formatSelectedAddonsInline, type SelectedAddonSnapshot } from '@/src/lib/addons'
import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import type {
  ComandaTicketData,
  PrecheckTicketData,
  SaleTicketData,
  ShiftReportTicketData,
  StoreTicketSettings,
  TicketAddon,
  TicketData,
} from './ticket.types'

export function roundTicketMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100
}

export function formatTicketMoney(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0
  return `$${safeValue.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatTicketSignedMoney(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${formatTicketMoney(Math.abs(value))}`
}

export function formatTicketFolio(folio: number): string {
  return `#${String(Math.max(0, Math.trunc(folio))).padStart(4, '0')}`
}

export function formatTicketDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const parts = new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${pick('day')} ${pick('month')} ${pick('year')} · ${pick('hour')}:${pick('minute')}`
}

export function formatTicketTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

export function formatTicketAddons(addons: TicketAddon[]): string {
  if (addons.length === 0) return ''
  return formatSelectedAddonsInline(
    addons as unknown as SelectedAddonSnapshot[]
  )
}

export function formatAddonNames(addons: TicketAddon[]): string {
  return addons.map((addon) => addon.name).filter(Boolean).join(', ')
}

export function sanitizeWhatsAppPhone(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length === 10) return `521${digits}`
  return digits
}

export function buildWhatsAppTicketUrl(
  ticket: TicketData,
  settings: StoreTicketSettings
): string {
  const text = formatTicketForWhatsApp(ticket, settings)
  const phone =
    ticket.kind === 'SALE'
      ? sanitizeWhatsAppPhone(ticket.customerPhone)
      : ''
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`
}

function formatSaleItemLines(
  ticket: SaleTicketData,
  settings: StoreTicketSettings
): string[] {
  const lines: string[] = []
  for (const item of ticket.items) {
    lines.push(`*${item.quantity}x ${item.productName}*`)
    lines.push(
      `   ${settings.option1Label}: ${item.color} · ${settings.option2Label}: ${item.size}`
    )
    const addons = formatTicketAddons(item.selectedAddons)
    if (addons) lines.push(`   Extras: ${addons}`)
    lines.push(`   Importe: ${formatTicketMoney(item.lineTotal)}`)
  }
  return lines
}

function formatSaleTicketText(
  ticket: SaleTicketData,
  settings: StoreTicketSettings
): string {
  const lines: string[] = []

  lines.push(`*${settings.name}*`)
  if (settings.address?.trim()) lines.push(settings.address.trim())
  if (settings.whatsappNumber?.trim()) {
    lines.push(`WhatsApp: ${settings.whatsappNumber.trim()}`)
  }

  lines.push('', `*TICKET DE VENTA ${ticket.folioLabel}*`)
  lines.push(
    `${formatTicketDateTime(ticket.confirmedAt ?? ticket.createdAt)} · ${ticket.channelLabel}`
  )
  lines.push(`Cliente: ${ticket.customerName}`)
  if (ticket.customerPhone) lines.push(`Teléfono: ${ticket.customerPhone}`)
  if (ticket.tableName) lines.push(`Mesa: ${ticket.tableName}`)

  lines.push('', '--------------------------------')
  lines.push(...formatSaleItemLines(ticket, settings))
  lines.push('--------------------------------')

  lines.push(`Subtotal: ${formatTicketMoney(ticket.subtotal)}`)
  if (ticket.discountAmount > 0) {
    const discountLabel = ticket.couponCode
      ? `Descuento (${ticket.couponCode})`
      : 'Descuento'
    lines.push(`${discountLabel}: -${formatTicketMoney(ticket.discountAmount)}`)
  }
  if (ticket.deliveryFee > 0) {
    lines.push(`Envío: +${formatTicketMoney(ticket.deliveryFee)}`)
  }
  if (ticket.tipAmount > 0) {
    lines.push(`Propina: +${formatTicketMoney(ticket.tipAmount)}`)
  }
  lines.push(`*TOTAL: ${formatTicketMoney(ticket.totalAmount)} MXN*`)

  lines.push('', `Pago: ${ticket.paymentMethodLabel}`)
  if (ticket.paymentMethod === 'CASH') {
    if (ticket.cashReceived !== null) {
      lines.push(`Recibido: ${formatTicketMoney(ticket.cashReceived)}`)
    }
    if (ticket.changeGiven !== null) {
      lines.push(`Cambio: ${formatTicketMoney(ticket.changeGiven)}`)
    }
  }

  if (ticket.fulfillmentType === 'DELIVERY') {
    lines.push('', '*Entrega a domicilio*')
    lines.push(`Recibe: ${ticket.deliveryRecipient || '—'}`)
    lines.push(`Teléfono: ${ticket.deliveryPhone || '—'}`)
    lines.push(
      `Dirección: ${
        [ticket.deliveryStreet, ticket.deliveryCity]
          .filter(Boolean)
          .join(', ') || '—'
      }`
    )
    if (ticket.deliveryReferences) {
      lines.push(`Referencias: ${ticket.deliveryReferences}`)
    }
  }

  if (ticket.notes?.trim()) lines.push('', `Nota: ${ticket.notes.trim()}`)
  if (settings.ticketFooterMessage?.trim()) {
    lines.push('', settings.ticketFooterMessage.trim())
  }

  return lines.join('\n')
}

function formatComandaItemLines(ticket: ComandaTicketData): string[] {
  const lines: string[] = []
  for (const item of ticket.items) {
    lines.push(`*${item.quantity}x ${item.productName}*`)
    lines.push(`   ${item.color} · ${item.size}`)
    if (item.selectedAddons.length > 0) {
      lines.push(`   *EXTRAS: ${formatAddonNames(item.selectedAddons)}*`)
    }
    if (item.notes?.trim()) lines.push(`   Nota: ${item.notes.trim()}`)
  }
  return lines
}

function formatComandaTicketText(
  ticket: ComandaTicketData,
  settings: StoreTicketSettings
): string {
  const lines: string[] = [
    `*${settings.name}*`,
    `*COMANDA ${ticket.folioLabel}*`,
    `${formatTicketDateTime(ticket.createdAt)} · ${ticket.channelLabel}`,
    `Cliente: ${ticket.customerName}`,
  ]
  if (ticket.tableName) lines.push(`Mesa: ${ticket.tableName}`)
  lines.push('', '--------------------------------')
  lines.push(...formatComandaItemLines(ticket))
  lines.push('--------------------------------')
  lines.push(`Total de piezas: ${ticket.totalPieces}`)
  if (ticket.notes?.trim()) lines.push('', `Nota del cliente: ${ticket.notes.trim()}`)
  return lines.join('\n')
}

function formatPrecheckTicketText(
  ticket: PrecheckTicketData,
  settings: StoreTicketSettings
): string {
  const lines: string[] = [
    `*${settings.name}*`,
    `*PRECUENTA · ${ticket.tableName}*`,
    formatTicketDateTime(ticket.generatedAt),
    `Referencia: ${ticket.guestName?.trim() || 'Sin referencia'}`,
  ]
  if (ticket.openedByName?.trim()) {
    lines.push(`Mesero: ${ticket.openedByName.trim()}`)
  }
  lines.push('', '--------------------------------')

  for (const item of ticket.items) {
    lines.push(`*${item.quantity}x ${item.productName}*`)
    if (item.variantLabel?.trim()) lines.push(`   ${item.variantLabel.trim()}`)
    const addons = formatTicketAddons(item.selectedAddons)
    if (addons) lines.push(`   Extras: ${addons}`)
    if (item.notes?.trim()) lines.push(`   Nota: ${item.notes.trim()}`)
    lines.push(`   Importe: ${formatTicketMoney(item.lineTotal)}`)
  }

  lines.push('--------------------------------')
  lines.push(`Subtotal: ${formatTicketMoney(ticket.subtotal)}`)
  lines.push(`*TOTAL: ${formatTicketMoney(ticket.total)} MXN*`)

  if (ticket.suggestedTips.length > 0) {
    lines.push('', '*Propina sugerida*')
    for (const tip of ticket.suggestedTips) {
      lines.push(
        `${tip.percent}%: ${formatTicketMoney(tip.amount)} (Total ${formatTicketMoney(tip.total)})`
      )
    }
  }

  lines.push('', ticket.note)
  return lines.join('\n')
}

function formatShiftReportText(
  ticket: ShiftReportTicketData,
  settings: StoreTicketSettings
): string {
  const title = ticket.reportType === 'X' ? 'CORTE X · EN VIVO' : 'CORTE Z'
  const lines: string[] = [
    `*${settings.name}*`,
    `*${title}*`,
    `Abierto: ${formatTicketDateTime(ticket.openedAt)}`,
  ]
  if (ticket.closedAt) {
    lines.push(`Cerrado: ${formatTicketDateTime(ticket.closedAt)}`)
  }
  lines.push(`Generado: ${formatTicketDateTime(ticket.generatedAt)}`)
  lines.push('', '--------------------------------')
  lines.push(`Fondo inicial: ${formatTicketMoney(ticket.openingAmount)}`)
  lines.push(`Ventas en efectivo: +${formatTicketMoney(ticket.cashSalesTotal)}`)
  lines.push(
    `Ventas por transferencia: +${formatTicketMoney(ticket.transferSalesTotal)}`
  )
  lines.push(`Ventas con tarjeta: +${formatTicketMoney(ticket.cardSalesTotal)}`)
  lines.push(`Total de ventas: ${formatTicketMoney(ticket.totalSales)}`)
  lines.push(`Entradas de efectivo: +${formatTicketMoney(ticket.cashInTotal)}`)
  lines.push(
    `Salidas / gastos: -${formatTicketMoney(ticket.cashOutTotal)}`
  )
  lines.push('--------------------------------')
  lines.push(`*Efectivo esperado: ${formatTicketMoney(ticket.expectedCash)}*`)
  lines.push(
    `Efectivo contado: ${
      ticket.countedCash !== null
        ? formatTicketMoney(ticket.countedCash)
        : '—'
    }`
  )
  lines.push(
    `Diferencia: ${
      ticket.difference !== null
        ? formatTicketSignedMoney(ticket.difference)
        : 'Sin arqueo'
    }`
  )

  if (ticket.movements.length > 0) {
    lines.push('', '*Movimientos de efectivo*')
    for (const movement of ticket.movements) {
      lines.push(
        `${movement.type === 'IN' ? '+' : '-'}${formatTicketMoney(movement.amount)} ${movement.reason}`
      )
    }
  }

  if (ticket.notes?.trim()) lines.push('', `Notas: ${ticket.notes.trim()}`)
  if (settings.ticketFooterMessage?.trim()) {
    lines.push('', settings.ticketFooterMessage.trim())
  }
  return lines.join('\n')
}

/**
 * Fuente única de texto plano para WhatsApp, compartir o respaldos.
 * Lee exclusivamente los contratos normalizados de `ticket.types.ts`.
 */
export function formatTicketForWhatsApp(
  ticket: TicketData,
  settings: StoreTicketSettings
): string {
  switch (ticket.kind) {
    case 'SALE':
      return formatSaleTicketText(ticket, settings)
    case 'COMANDA':
      return formatComandaTicketText(ticket, settings)
    case 'PRECHECK':
      return formatPrecheckTicketText(ticket, settings)
    case 'SHIFT_REPORT':
      return formatShiftReportText(ticket, settings)
  }
}
