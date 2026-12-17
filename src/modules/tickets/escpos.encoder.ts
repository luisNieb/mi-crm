import {
  formatAddonNames,
  formatTicketAddons,
  formatTicketDateTime,
  formatTicketMoney,
  formatTicketSignedMoney,
  formatTicketTime,
} from './ticket.formatters'
import type {
  StoreTicketSettings,
  TicketData,
  TicketPaperWidth,
} from './ticket.types'

const ESC = 0x1b
const GS = 0x1d

const CMD_INIT = [ESC, 0x40] as const
const CMD_ALIGN_LEFT = [ESC, 0x61, 0x00] as const
const CMD_ALIGN_CENTER = [ESC, 0x61, 0x01] as const
const CMD_ALIGN_RIGHT = [ESC, 0x61, 0x02] as const
const CMD_BOLD_ON = [ESC, 0x45, 0x01] as const
const CMD_BOLD_OFF = [ESC, 0x45, 0x00] as const
const CMD_DOUBLE_HEIGHT_ON = [GS, 0x21, 0x10] as const
const CMD_DOUBLE_HEIGHT_OFF = [GS, 0x21, 0x00] as const
const CMD_CUT_PARTIAL = [GS, 0x56, 0x01] as const

/**
 * Caracteres españoles con el mismo byte en CP437, CP850 y PC858.
 * Así el ticket se ve bien aunque la impresora use cualquiera de esas tablas.
 */
const SHARED_CP_BYTES: Record<string, number> = {
  'ü': 0x81,
  'é': 0x82,
  'á': 0xa0,
  'í': 0xa1,
  'ó': 0xa2,
  'ú': 0xa3,
  'ñ': 0xa4,
  'Ñ': 0xa5,
  '¿': 0xa8,
  '¡': 0xad,
  'ª': 0xa6,
  'º': 0xa7,
  '°': 0xf8,
  'Ü': 0x9a,
}

const CHAR_REPLACEMENTS: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201c': '"',
  '\u201d': '"',
  '\u2013': '-',
  '\u2014': '-',
  '\u2026': '...',
  '\u2022': '*',
  '\u00a0': ' ',
  '\u20ac': '$',
  '\t': ' ',
}

export function columnsForPaperWidth(width: TicketPaperWidth): number {
  return width === '58mm' ? 32 : 48
}

/**
 * Normaliza texto para impresoras térmicas estándar:
 * conserva acentos españoles compatibles, reemplaza tipografía Unicode y
 * elimina emojis o símbolos que la impresora no puede representar.
 */
export function sanitizeEscPosText(input: string): string {
  const normalized = (input ?? '').normalize('NFC')
  let result = ''

  for (const char of normalized) {
    const code = char.codePointAt(0) ?? 0
    if (char === '\n') {
      result += '\n'
      continue
    }
    if (char === '\r') continue
    if (code >= 0x20 && code <= 0x7e) {
      result += char
      continue
    }
    if (SHARED_CP_BYTES[char] !== undefined) {
      result += char
      continue
    }
    if (CHAR_REPLACEMENTS[char] !== undefined) {
      result += CHAR_REPLACEMENTS[char]
      continue
    }

    const stripped = char.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    if (!stripped) continue
    for (const plain of stripped) {
      const plainCode = plain.codePointAt(0) ?? 0
      if (plainCode >= 0x20 && plainCode <= 0x7e) {
        result += plain
      } else if (SHARED_CP_BYTES[plain] !== undefined) {
        result += plain
      }
    }
  }

  return result
}

/** Codifica texto ya normalizado usando bytes compatibles CP437/CP850/PC858. */
export function encodeEscPosText(text: string): Uint8Array {
  const sanitized = sanitizeEscPosText(text)
  const bytes: number[] = []
  for (const char of sanitized) {
    const code = char.codePointAt(0) ?? 0
    if (code === 0x0a) {
      bytes.push(0x0a)
    } else if (code >= 0x20 && code <= 0x7e) {
      bytes.push(code)
    } else {
      const mapped = SHARED_CP_BYTES[char]
      if (mapped !== undefined) bytes.push(mapped)
    }
  }
  return Uint8Array.from(bytes)
}

function wrapForColumns(text: string, width: number): string[] {
  const safeWidth = Math.max(1, width)
  const paragraphs = sanitizeEscPosText(text).split('\n')
  const result: string[] = []

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      result.push('')
      continue
    }

    const words = paragraph.trim().split(/\s+/)
    let current = ''
    for (const word of words) {
      if (!current) {
        current = word
      } else if (current.length + 1 + word.length <= safeWidth) {
        current = `${current} ${word}`
      } else {
        result.push(current)
        current = word
      }

      while (current.length > safeWidth) {
        result.push(current.slice(0, safeWidth))
        current = current.slice(safeWidth)
      }
    }
    if (current) result.push(current)
  }

  return result.length > 0 ? result : ['']
}

class EscPosBuilder {
  readonly columns: number
  private readonly bytes: number[] = []

  constructor(columns: number) {
    this.columns = columns
    this.raw(CMD_INIT)
  }

  raw(data: readonly number[] | Uint8Array): void {
    for (const byte of data) this.bytes.push(byte & 0xff)
  }

  text(value: string): void {
    this.raw(encodeEscPosText(value))
  }

  line(value = ''): void {
    if (value) this.text(value)
    this.raw([0x0a])
  }

  align(value: 'left' | 'center' | 'right'): void {
    this.raw(
      value === 'center'
        ? CMD_ALIGN_CENTER
        : value === 'right'
          ? CMD_ALIGN_RIGHT
          : CMD_ALIGN_LEFT
    )
  }

  bold(enabled: boolean): void {
    this.raw(enabled ? CMD_BOLD_ON : CMD_BOLD_OFF)
  }

  doubleHeight(enabled: boolean): void {
    this.raw(enabled ? CMD_DOUBLE_HEIGHT_ON : CMD_DOUBLE_HEIGHT_OFF)
  }

  separator(char = '-'): void {
    this.line(char.repeat(this.columns))
  }

  detail(value: string, indent = 2): void {
    const safeIndent = Math.max(0, Math.min(indent, this.columns - 1))
    const lines = wrapForColumns(value, this.columns - safeIndent)
    for (const line of lines) {
      this.line(`${' '.repeat(safeIndent)}${line}`)
    }
  }

  twoColumns(
    left: string,
    right: string,
    options?: { indent?: number; rightBold?: boolean }
  ): void {
    const indent = Math.max(0, Math.min(options?.indent ?? 0, this.columns - 1))
    const safeRight = sanitizeEscPosText(right)
    const usableWidth = Math.max(1, this.columns - indent)

    if (safeRight.length + 2 >= usableWidth) {
      const leftLines = wrapForColumns(left, usableWidth)
      for (const line of leftLines) this.line(`${' '.repeat(indent)}${line}`)
      if (options?.rightBold) this.bold(true)
      this.line(`${' '.repeat(indent)}${safeRight}`)
      if (options?.rightBold) this.bold(false)
      return
    }

    const leftWidth = Math.max(1, usableWidth - safeRight.length - 1)
    const leftLines = wrapForColumns(left, leftWidth)
    leftLines.forEach((line, index) => {
      const leftPart = `${' '.repeat(indent)}${line}`
      if (index === 0) {
        const padWidth = Math.max(0, this.columns - safeRight.length)
        const spacer = ' '.repeat(Math.max(0, padWidth - leftPart.length))
        if (options?.rightBold) this.bold(true)
        this.line(`${leftPart}${spacer}${safeRight}`)
        if (options?.rightBold) this.bold(false)
      } else {
        this.line(leftPart)
      }
    })
  }

  feed(lines = 3): void {
    const safeLines = Math.max(0, Math.min(255, Math.trunc(lines)))
    if (safeLines > 0) this.raw([ESC, 0x64, safeLines])
  }

  cut(): void {
    this.raw(CMD_CUT_PARTIAL)
  }

  toUint8Array(): Uint8Array {
    return Uint8Array.from(this.bytes)
  }
}

function createBuilder(
  settings: StoreTicketSettings,
  options?: { paperWidth?: TicketPaperWidth }
): EscPosBuilder {
  const width = options?.paperWidth ?? settings.ticketPaperWidth
  return new EscPosBuilder(columnsForPaperWidth(width))
}

function writeStoreHeader(
  builder: EscPosBuilder,
  settings: StoreTicketSettings,
  title: string,
  subtitle?: string
): void {
  builder.align('center')
  builder.bold(true)
  builder.doubleHeight(true)
  builder.line(settings.name.toUpperCase())
  builder.doubleHeight(false)
  if (settings.address) builder.line(settings.address)
  if (settings.whatsappNumber) {
    builder.line(`WhatsApp: ${settings.whatsappNumber}`)
  }
  builder.line(title)
  if (subtitle) {
    builder.doubleHeight(true)
    builder.line(subtitle)
    builder.doubleHeight(false)
  }
  builder.bold(false)
  builder.align('left')
  builder.separator()
}

function finishTicket(
  builder: EscPosBuilder,
  settings: StoreTicketSettings,
  fallbackFooter?: string
): Uint8Array {
  const footer = settings.ticketFooterMessage?.trim() || fallbackFooter?.trim()
  if (footer) {
    builder.separator()
    builder.align('center')
    builder.bold(true)
    for (const line of wrapForColumns(footer, builder.columns)) {
      builder.line(line)
    }
    builder.bold(false)
    builder.align('left')
  }
  builder.feed(4)
  builder.cut()
  return builder.toUint8Array()
}

function buildSaleTicket(
  ticket: Extract<TicketData, { kind: 'SALE' }>,
  settings: StoreTicketSettings,
  builder: EscPosBuilder
): Uint8Array {
  writeStoreHeader(
    builder,
    settings,
    'TICKET DE VENTA',
    ticket.folioLabel
  )

  builder.twoColumns(
    'Fecha',
    formatTicketDateTime(ticket.confirmedAt ?? ticket.createdAt)
  )
  builder.twoColumns('Hora', formatTicketTime(ticket.confirmedAt ?? ticket.createdAt))
  builder.twoColumns('Canal', ticket.channelLabel)
  if (ticket.tableName) builder.twoColumns('Mesa', ticket.tableName)
  builder.twoColumns('Cliente', ticket.customerName)
  if (ticket.customerPhone) {
    builder.twoColumns('Teléfono', ticket.customerPhone)
  }
  if (ticket.isWholesale) {
    builder.twoColumns('Precio', settings.wholesalePriceLabel)
  }
  builder.separator()

  for (const item of ticket.items) {
    builder.bold(true)
    builder.twoColumns(
      `${item.quantity}x ${item.productName}`,
      formatTicketMoney(item.lineTotal)
    )
    builder.bold(false)
    builder.detail(
      `${settings.option1Label}: ${item.color} · ${settings.option2Label}: ${item.size}`,
      2
    )
    builder.detail(
      `${item.quantity} x ${formatTicketMoney(item.unitPrice)}`,
      2
    )
    if (item.selectedAddons.length > 0) {
      builder.detail(formatTicketAddons(item.selectedAddons), 4)
    }
  }

  builder.separator()
  builder.twoColumns(
    `Subtotal (${ticket.totalPieces} ${
      ticket.totalPieces === 1 ? 'pieza' : 'piezas'
    })`,
    formatTicketMoney(ticket.subtotal)
  )
  if (ticket.discountAmount > 0) {
    builder.twoColumns(
      ticket.couponCode
        ? `Descuento (${ticket.couponCode})`
        : 'Descuento',
      `-${formatTicketMoney(ticket.discountAmount)}`
    )
  }
  if (ticket.deliveryFee > 0) {
    builder.twoColumns(
      'Envío',
      `+${formatTicketMoney(ticket.deliveryFee)}`
    )
  }
  if (ticket.tipAmount > 0) {
    builder.twoColumns('Propina', `+${formatTicketMoney(ticket.tipAmount)}`)
  }
  builder.separator()
  builder.bold(true)
  builder.twoColumns(
    'TOTAL',
    `${formatTicketMoney(ticket.totalAmount)} MXN`,
    { rightBold: true }
  )
  builder.bold(false)

  builder.separator()
  builder.twoColumns('Pago', ticket.paymentMethodLabel)
  if (ticket.paymentMethod === 'CASH' && ticket.cashReceived !== null) {
    builder.twoColumns('Recibido', formatTicketMoney(ticket.cashReceived))
  }
  if (ticket.paymentMethod === 'CASH' && ticket.changeGiven !== null) {
    builder.twoColumns('Cambio', formatTicketMoney(ticket.changeGiven))
  }
  builder.twoColumns('Estado', ticket.statusLabel)

  if (ticket.fulfillmentType === 'DELIVERY') {
    builder.separator()
    builder.bold(true)
    builder.line('ENTREGA A DOMICILIO')
    builder.bold(false)
    builder.detail(`Recibe: ${ticket.deliveryRecipient || '—'}`, 1)
    builder.detail(`Teléfono: ${ticket.deliveryPhone || '—'}`, 1)
    builder.detail(
      `Dirección: ${
        [ticket.deliveryStreet, ticket.deliveryCity]
          .filter(Boolean)
          .join(', ') || '—'
      }`,
      1
    )
    if (ticket.deliveryReferences) {
      builder.detail(`Referencias: ${ticket.deliveryReferences}`, 1)
    }
  }

  if (ticket.notes) {
    builder.separator()
    builder.detail(`Nota: ${ticket.notes}`, 1)
  }

  return finishTicket(builder, settings, '¡Gracias por su compra!')
}

function buildComandaTicket(
  ticket: Extract<TicketData, { kind: 'COMANDA' }>,
  settings: StoreTicketSettings,
  builder: EscPosBuilder
): Uint8Array {
  writeStoreHeader(
    builder,
    settings,
    'COMANDA DE PREPARACIÓN',
    ticket.folioLabel
  )

  builder.align('center')
  builder.bold(true)
  builder.doubleHeight(true)
  builder.line(ticket.channelLabel.toUpperCase())
  if (ticket.tableName) builder.line(ticket.tableName.toUpperCase())
  builder.doubleHeight(false)
  builder.line(formatTicketTime(ticket.createdAt))
  builder.line(formatTicketDateTime(ticket.createdAt))
  builder.bold(false)
  builder.align('left')
  builder.separator()

  builder.twoColumns('Cliente', ticket.customerName)
  builder.twoColumns('Estado', ticket.statusLabel)
  builder.separator()

  for (const item of ticket.items) {
    builder.bold(true)
    builder.doubleHeight(true)
    builder.line(`${item.quantity}x ${item.productName}`)
    builder.doubleHeight(false)
    builder.bold(false)
    builder.detail(`${item.color} · ${item.size}`, 2)
    if (item.selectedAddons.length > 0) {
      builder.bold(true)
      builder.detail(`EXTRAS: ${formatAddonNames(item.selectedAddons)}`, 2)
      builder.bold(false)
    }
    if (item.notes) {
      builder.bold(true)
      builder.detail(`NOTA: ${item.notes}`, 2)
      builder.bold(false)
    }
  }

  builder.separator()
  if (ticket.notes) {
    builder.bold(true)
    builder.detail(`NOTA DEL CLIENTE: ${ticket.notes}`, 1)
    builder.bold(false)
    builder.separator()
  }
  builder.twoColumns('Total de piezas', String(ticket.totalPieces))

  return finishTicket(builder, settings)
}

function buildPrecheckTicket(
  ticket: Extract<TicketData, { kind: 'PRECHECK' }>,
  settings: StoreTicketSettings,
  builder: EscPosBuilder
): Uint8Array {
  writeStoreHeader(builder, settings, 'PRECUENTA', ticket.tableName)

  builder.twoColumns('Mesa', ticket.tableName)
  builder.twoColumns('Referencia', ticket.guestName || 'Sin referencia')
  builder.twoColumns('Personas', String(ticket.guestsCount))
  if (ticket.openedByName) builder.twoColumns('Mesero', ticket.openedByName)
  builder.twoColumns('Apertura', formatTicketDateTime(ticket.openedAt))
  builder.twoColumns('Impresión', formatTicketDateTime(ticket.generatedAt))
  builder.separator()

  for (const item of ticket.items) {
    builder.bold(true)
    builder.twoColumns(
      `${item.quantity}x ${item.productName}`,
      formatTicketMoney(item.lineTotal)
    )
    builder.bold(false)
    if (item.variantLabel) builder.detail(item.variantLabel, 2)
    if (item.selectedAddons.length > 0) {
      builder.detail(formatTicketAddons(item.selectedAddons), 2)
    }
    if (item.notes) builder.detail(`Nota: ${item.notes}`, 2)
  }

  builder.separator()
  builder.twoColumns('Subtotal', formatTicketMoney(ticket.subtotal))
  builder.bold(true)
  builder.twoColumns(
    'TOTAL',
    `${formatTicketMoney(ticket.total)} MXN`,
    { rightBold: true }
  )
  builder.bold(false)

  if (ticket.suggestedTips.length > 0) {
    builder.separator()
    builder.line('PROPINA SUGERIDA')
    for (const tip of ticket.suggestedTips) {
      builder.twoColumns(
        `${tip.percent}%`,
        `${formatTicketMoney(tip.amount)} · Total ${formatTicketMoney(
          tip.total
        )}`
      )
    }
  }

  builder.separator()
  builder.align('center')
  for (const line of wrapForColumns(ticket.note, builder.columns)) {
    builder.line(line)
  }
  builder.align('left')

  return finishTicket(builder, settings)
}

function buildShiftReportTicket(
  ticket: Extract<TicketData, { kind: 'SHIFT_REPORT' }>,
  settings: StoreTicketSettings,
  builder: EscPosBuilder
): Uint8Array {
  const title =
    ticket.reportType === 'X' ? 'CORTE X · EN VIVO' : 'CORTE Z · CIERRE'
  writeStoreHeader(builder, settings, title)

  builder.twoColumns('Turno', ticket.isLive ? 'Abierto' : 'Cerrado')
  builder.twoColumns('Apertura', formatTicketDateTime(ticket.openedAt))
  if (ticket.closedAt) {
    builder.twoColumns('Cierre', formatTicketDateTime(ticket.closedAt))
  }
  builder.twoColumns('Generado', formatTicketDateTime(ticket.generatedAt))
  builder.separator()

  builder.twoColumns(
    'Fondo inicial',
    formatTicketMoney(ticket.openingAmount)
  )
  builder.twoColumns(
    'Ventas en efectivo',
    `+${formatTicketMoney(ticket.cashSalesTotal)}`
  )
  builder.twoColumns(
    'Ventas por transferencia',
    `+${formatTicketMoney(ticket.transferSalesTotal)}`
  )
  builder.twoColumns(
    'Ventas con tarjeta',
    `+${formatTicketMoney(ticket.cardSalesTotal)}`
  )
  builder.twoColumns(
    'Total de ventas',
    formatTicketMoney(ticket.totalSales)
  )
  builder.twoColumns(
    'Entradas de efectivo',
    `+${formatTicketMoney(ticket.cashInTotal)}`
  )
  builder.twoColumns(
    'Salidas / gastos',
    `-${formatTicketMoney(ticket.cashOutTotal)}`
  )
  builder.separator()

  builder.bold(true)
  builder.twoColumns(
    'EFECTIVO ESPERADO',
    formatTicketMoney(ticket.expectedCash),
    { rightBold: true }
  )
  builder.bold(false)
  builder.twoColumns(
    'Efectivo contado',
    ticket.countedCash !== null
      ? formatTicketMoney(ticket.countedCash)
      : '—'
  )
  builder.twoColumns(
    'Diferencia',
    ticket.difference !== null
      ? formatTicketSignedMoney(ticket.difference)
      : 'Sin arqueo'
  )

  if (ticket.movements.length > 0) {
    builder.separator()
    builder.line('MOVIMIENTOS DE EFECTIVO')
    for (const movement of ticket.movements) {
      builder.twoColumns(
        `${movement.type === 'IN' ? '+' : '-'} ${movement.reason}`,
        formatTicketMoney(movement.amount)
      )
    }
  }

  if (ticket.notes) {
    builder.separator()
    builder.detail(`Notas: ${ticket.notes}`, 1)
  }

  return finishTicket(builder, settings)
}

export function buildEscPosTicket(
  ticket: TicketData,
  settings: StoreTicketSettings,
  options?: { paperWidth?: TicketPaperWidth }
): Uint8Array {
  const builder = createBuilder(settings, options)
  switch (ticket.kind) {
    case 'SALE':
      return buildSaleTicket(ticket, settings, builder)
    case 'COMANDA':
      return buildComandaTicket(ticket, settings, builder)
    case 'PRECHECK':
      return buildPrecheckTicket(ticket, settings, builder)
    case 'SHIFT_REPORT':
      return buildShiftReportTicket(ticket, settings, builder)
  }
}

/** Ticket corto para probar la impresora desde Configuración. */
export function buildEscPosTestSlip(
  settings: StoreTicketSettings,
  paperWidth: TicketPaperWidth = settings.ticketPaperWidth,
  now: Date = new Date()
): Uint8Array {
  const builder = new EscPosBuilder(columnsForPaperWidth(paperWidth))
  builder.align('center')
  builder.bold(true)
  builder.doubleHeight(true)
  builder.line((settings.name || 'Mi tienda').toUpperCase())
  builder.doubleHeight(false)
  builder.line('PRUEBA DE IMPRESORA')
  builder.bold(false)
  builder.separator()
  builder.align('left')
  builder.twoColumns('Ancho configurado', paperWidth)
  builder.twoColumns('Columnas', String(builder.columns))
  builder.twoColumns('Fecha', formatTicketDateTime(now.toISOString()))
  builder.separator()
  builder.align('center')
  builder.line('Si puedes leer este ticket,')
  builder.line('tu impresora está lista.')
  builder.bold(true)
  builder.line('¡Todo listo para vender!')
  builder.bold(false)
  builder.align('left')
  builder.feed(4)
  builder.cut()
  return builder.toUint8Array()
}
