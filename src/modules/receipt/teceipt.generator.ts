import type { BusinessType } from '@/src/generated/prisma'
import { formatSelectedAddonsInline } from '@/src/lib/addons'
import { formatTicketForWhatsApp } from '@/src/modules/tickets/ticket.formatters'
import type {
  StoreTicketSettings,
  TicketData,
  TicketPaperWidth,
} from '@/src/modules/tickets/ticket.types'

export interface ReceiptStoreInfo {
  name: string
  businessType?: BusinessType
  whatsappNumber?: string | null
  brandColor?: string | null
  option1Label?: string | null
  option2Label?: string | null
  retailPriceLabel?: string | null
  wholesalePriceLabel?: string | null
}

export interface ReceiptOrderData {
  folio: number
  customerName: string
  customerPhone?: string | null
  /** Permite imprimir "COMANDA / Por preparar" en alimentos. */
  status?: 'PENDING' | 'PREPARING' | 'COMPLETED' | 'CANCELLED'
  isWholesale: boolean
  paymentMethod?: 'CASH' | 'TRANSFER' | 'CARD' | null
  totalAmount: number
  cashReceived?: number | null
  changeGiven?: number | null
  couponCode?: string | null
  discountAmount?: number
  fulfillmentType?: 'PICKUP' | 'DELIVERY'
  deliveryRecipient?: string | null
  deliveryPhone?: string | null
  deliveryStreet?: string | null
  deliveryCity?: string | null
  deliveryReferences?: string | null
  deliveryFee?: number
  tableSessionId?: string | null
  tableName?: string | null
  tipAmount?: number
  notes?: string | null
  confirmedAt: string | null
  createdAt: string
  items: {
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
    addonsTotal?: number
  }[]
}

/**
 * Divide un texto largo en múltiples líneas según el ancho máximo permitido en canvas.
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let currentLine = ''

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine)
      currentLine = word
    } else {
      currentLine = testLine
    }
  }
  if (currentLine) lines.push(currentLine)
  return lines
}

/** Ajuste simple de texto para calcular alturas antes de dibujar en canvas. */
function wrapPlainText(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let currentLine = ''

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word
    if (testLine.length > maxChars && currentLine) {
      lines.push(currentLine)
      currentLine = word
    } else {
      currentLine = testLine
    }
  }
  if (currentLine) lines.push(currentLine)
  return lines.length > 0 ? lines : ['']
}

/**
 * Genera una Nota de Remisión en PNG de alta nitidez (2x) lista para descargar o compartir por WhatsApp.
 */
export async function generateReceiptPngBlob(
  store: ReceiptStoreInfo,
  order: ReceiptOrderData
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  const width = 760
  const padding = 44
  const contentWidth = width - padding * 2
  const accentColor = store.brandColor || '#111827'
  const opt1 = store.option1Label?.trim() || 'Color'
  const opt2 = store.option2Label?.trim() || 'Talla'
  const retailLabel = store.retailPriceLabel?.trim() || 'Menudeo'
  const wholesaleLabel = store.wholesalePriceLabel?.trim() || 'Mayoreo'
  const isFood = store.businessType === 'FOOD'
  const isPreparing = order.status === 'PREPARING'
  const documentTitle = isFood && isPreparing ? 'COMANDA' : 'NOTA DE REMISIÓN'
  const saleStatusLabel =
    order.status === 'PREPARING'
      ? 'Por preparar'
      : order.status === 'CANCELLED'
        ? 'Cancelado'
        : 'Pagado'

  // Líneas de extras por partida para altura dinámica y render posterior.
  const itemAddonLines = order.items.map((item) => {
    if (!item.selectedAddons || item.selectedAddons.length === 0) return []
    return wrapPlainText(formatSelectedAddonsInline(item.selectedAddons), 52)
  })

  // Calcular altura dinámica según cantidad de partidas y notas
  const baseHeaderHeight = 250
  const rowHeight = 58
  const extraLinesHeight = itemAddonLines.reduce(
    (sum, lines) => sum + lines.length * 16,
    0
  )
  const itemsBlockHeight =
    Math.max(1, order.items.length) * rowHeight + extraLinesHeight + 48
  const notesHeight = order.notes ? 72 : 0

  const discountAmount = order.discountAmount ?? 0
  const deliveryFee = order.deliveryFee ?? 0
  const tipAmount = order.tipAmount ?? 0
  const isDelivery = order.fulfillmentType === 'DELIVERY'

  const deliveryRawLines: string[] = []
  if (isDelivery) {
    deliveryRawLines.push(
      `Recibe: ${order.deliveryRecipient || '—'} · Tel: ${
        order.deliveryPhone || '—'
      }`
    )
    deliveryRawLines.push(
      `Dirección: ${
        [order.deliveryStreet, order.deliveryCity]
          .filter(Boolean)
          .join(', ') || '—'
      }`
    )
    if (order.deliveryReferences) {
      deliveryRawLines.push(`Referencias: ${order.deliveryReferences}`)
    }
  }
  const deliveryLines = deliveryRawLines.flatMap((line) =>
    wrapPlainText(line, 74)
  )
  const deliveryBoxHeight = isDelivery
    ? 44 + deliveryLines.length * 21
    : 0
  const deliveryBlockHeight = isDelivery ? deliveryBoxHeight + 14 : 0

  const breakdownRows: Array<{
    label: string
    value: string
    valueColor: string
  }> = []
  if (discountAmount > 0 || deliveryFee > 0 || tipAmount > 0) {
    const productsSubtotal = Math.max(
      0,
      order.totalAmount - deliveryFee + discountAmount - tipAmount
    )
    breakdownRows.push({
      label: 'Subtotal productos',
      value: `$${productsSubtotal.toLocaleString('es-MX')} MXN`,
      valueColor: '#111827',
    })
    if (discountAmount > 0) {
      breakdownRows.push({
        label: order.couponCode
          ? `Cupón ${order.couponCode}`
          : 'Descuento lealtad',
        value: `-$${discountAmount.toLocaleString('es-MX')} MXN`,
        valueColor: '#047857',
      })
    }
    if (deliveryFee > 0) {
      breakdownRows.push({
        label: 'Envío a domicilio',
        value: `+$${deliveryFee.toLocaleString('es-MX')} MXN`,
        valueColor: '#111827',
      })
    }
    if (tipAmount > 0) {
      breakdownRows.push({
        label: 'Propina',
        value: `+$${tipAmount.toLocaleString('es-MX')} MXN`,
        valueColor: '#0369A1',
      })
    }
  }
  const formatCash = (value: number) =>
    value.toLocaleString('es-MX', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  if (order.cashReceived != null) {
    breakdownRows.push({
      label: 'Recibido',
      value: `$${formatCash(order.cashReceived)} MXN`,
      valueColor: '#111827',
    })
  }
  if (order.changeGiven != null) {
    breakdownRows.push({
      label: 'Cambio',
      value: `$${formatCash(order.changeGiven)} MXN`,
      valueColor: '#047857',
    })
  }
  const breakdownBoxHeight =
    breakdownRows.length > 0 ? 20 + breakdownRows.length * 26 : 0
  const breakdownHeight =
    breakdownRows.length > 0 ? breakdownBoxHeight + 14 : 0

  const footerHeight = 165
  const height =
    baseHeaderHeight +
    itemsBlockHeight +
    notesHeight +
    deliveryBlockHeight +
    breakdownHeight +
    footerHeight

  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para la nota de remisión.')
  }

  ctx.scale(scale, scale)

  // Fondo blanco
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)

  // Franja superior con color de marca
  ctx.fillStyle = accentColor
  ctx.fillRect(0, 0, width, 14)

  let y = 54

  // Encabezado: Nombre de tienda y etiqueta de Nota de Remisión
  ctx.fillStyle = '#111827'
  ctx.font = '800 28px system-ui, -apple-system, sans-serif'
  ctx.fillText(store.name, padding, y)

  ctx.fillStyle = '#6B7280'
  ctx.font = '700 13px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(documentTitle, width - padding, y - 12)

  ctx.fillStyle = accentColor
  ctx.font = '800 22px system-ui, -apple-system, sans-serif'
  ctx.fillText(`Folio #${order.folio}`, width - padding, y + 14)
  ctx.textAlign = 'left'

  y += 28
  if (store.whatsappNumber) {
    ctx.fillStyle = '#4B5563'
    ctx.font = '500 14px system-ui, -apple-system, sans-serif'
    ctx.fillText(`WhatsApp: ${store.whatsappNumber}`, padding, y)
    y += 22
  }

  // Caja de datos del cliente y fecha
  y += 14
  ctx.fillStyle = '#F9FAFB'
  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(padding, y, contentWidth, 92, 14)
  ctx.fill()
  ctx.stroke()

  const dateObj = new Date(order.confirmedAt || order.createdAt)
  const formattedDate = dateObj.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  ctx.fillStyle = '#6B7280'
  ctx.font = '600 12px system-ui, -apple-system, sans-serif'
  ctx.fillText('CLIENTE', padding + 18, y + 26)
  ctx.textAlign = 'right'
  ctx.fillText('FECHA Y MODALIDAD', width - padding - 18, y + 26)
  ctx.textAlign = 'left'

  ctx.fillStyle = '#111827'
  ctx.font = '700 17px system-ui, -apple-system, sans-serif'
  ctx.fillText(order.customerName, padding + 18, y + 52)

  const customerMeta = [
    order.customerPhone ? `Tel: ${order.customerPhone}` : null,
    order.tableName ? `Mesa: ${order.tableName}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  if (customerMeta) {
    ctx.fillStyle = '#4B5563'
    ctx.font = '500 13px system-ui, -apple-system, sans-serif'
    ctx.fillText(customerMeta, padding + 18, y + 73)
  }

  ctx.textAlign = 'right'
  ctx.fillStyle = '#111827'
  ctx.font = '600 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(formattedDate, width - padding - 18, y + 52)

  ctx.fillStyle = '#059669'
  ctx.font = '700 13px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `${order.isWholesale ? wholesaleLabel : retailLabel} · ${saleStatusLabel}`,
    width - padding - 18,
    y + 73
  )
  ctx.textAlign = 'left'

  y += 122

  // Encabezado de tabla de artículos
  ctx.fillStyle = '#6B7280'
  ctx.font = '700 12px system-ui, -apple-system, sans-serif'
  ctx.fillText('CANT.', padding, y)
  ctx.fillText('DESCRIPCIÓN', padding + 64, y)
  ctx.textAlign = 'right'
  ctx.fillText('P. UNIT', width - padding - 115, y)
  ctx.fillText('IMPORTE', width - padding, y)
  ctx.textAlign = 'left'

  y += 12
  ctx.strokeStyle = '#D1D5DB'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(padding, y)
  ctx.lineTo(width - padding, y)
  ctx.stroke()

  y += 28

  // Filas de productos
  let totalPieces = 0
  for (let itemIndex = 0; itemIndex < order.items.length; itemIndex += 1) {
    const item = order.items[itemIndex]
    const addonLines = itemAddonLines[itemIndex] ?? []
    totalPieces += item.quantity
    const lineTotal = item.unitPrice * item.quantity

    ctx.fillStyle = '#111827'
    ctx.font = '800 15px system-ui, -apple-system, sans-serif'
    ctx.fillText(`${item.quantity}`, padding + 10, y)

    const titleLines = wrapText(ctx, item.productName, contentWidth - 280)
    ctx.font = '700 15px system-ui, -apple-system, sans-serif'
    ctx.fillText(titleLines[0] || item.productName, padding + 64, y)

    ctx.fillStyle = '#6B7280'
    ctx.font = '500 13px system-ui, -apple-system, sans-serif'
    ctx.fillText(
      `${opt1}: ${item.color} · ${opt2}: ${item.size}`,
      padding + 64,
      y + 20
    )

    if (addonLines.length > 0) {
      ctx.fillStyle = '#0369A1'
      ctx.font = '700 12px system-ui, -apple-system, sans-serif'
      addonLines.forEach((line, lineIndex) => {
        ctx.fillText(line, padding + 64, y + 37 + lineIndex * 16)
      })
    }

    ctx.textAlign = 'right'
    ctx.fillStyle = '#4B5563'
    ctx.font = '500 14px system-ui, -apple-system, sans-serif'
    ctx.fillText(
      `$${item.unitPrice.toLocaleString('es-MX')}`,
      width - padding - 115,
      y + 6
    )

    ctx.fillStyle = '#111827'
    ctx.font = '700 15px system-ui, -apple-system, sans-serif'
    ctx.fillText(
      `$${lineTotal.toLocaleString('es-MX')}`,
      width - padding,
      y + 6
    )
    ctx.textAlign = 'left'

    y += 34 + addonLines.length * 16
    ctx.strokeStyle = '#F3F4F6'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(padding, y)
    ctx.lineTo(width - padding, y)
    ctx.stroke()

    y += 24
  }

  // Notas si existen
  if (order.notes) {
    ctx.fillStyle = '#FEF3C7'
    ctx.beginPath()
    ctx.roundRect(padding, y, contentWidth, 48, 10)
    ctx.fill()

    ctx.fillStyle = '#92400E'
    ctx.font = '600 13px system-ui, -apple-system, sans-serif'
    ctx.fillText(`Nota: ${order.notes}`, padding + 14, y + 29)
    y += 68
  }

  // Datos de entrega a domicilio
  if (isDelivery) {
    ctx.fillStyle = '#EEF2FF'
    ctx.beginPath()
    ctx.roundRect(padding, y, contentWidth, deliveryBoxHeight, 12)
    ctx.fill()

    ctx.fillStyle = '#3730A3'
    ctx.font = '800 12px system-ui, -apple-system, sans-serif'
    ctx.fillText('ENTREGA A DOMICILIO', padding + 14, y + 24)

    ctx.fillStyle = '#1E1B4B'
    ctx.font = '600 13px system-ui, -apple-system, sans-serif'
    let lineY = y + 46
    for (const line of deliveryLines) {
      ctx.fillText(line, padding + 14, lineY)
      lineY += 21
    }
    y += deliveryBlockHeight
  }

  // Desglose de subtotal, cupón y envío
  if (breakdownRows.length > 0) {
    ctx.fillStyle = '#F3F4F6'
    ctx.beginPath()
    ctx.roundRect(padding, y, contentWidth, breakdownBoxHeight, 10)
    ctx.fill()

    let rowY = y + 25
    for (const row of breakdownRows) {
      ctx.textAlign = 'left'
      ctx.fillStyle = '#4B5563'
      ctx.font = '600 13px system-ui, -apple-system, sans-serif'
      ctx.fillText(row.label, padding + 14, rowY)

      ctx.textAlign = 'right'
      ctx.fillStyle = row.valueColor
      ctx.font = '700 13px system-ui, -apple-system, sans-serif'
      ctx.fillText(row.value, width - padding - 14, rowY)
      rowY += 26
    }
    ctx.textAlign = 'left'
    y += breakdownHeight
  }

  // Bloque de Total
  y += 6
  ctx.fillStyle = '#111827'
  ctx.beginPath()
  ctx.roundRect(padding, y, contentWidth, 68, 14)
  ctx.fill()

  ctx.fillStyle = '#D1D5DB'
  ctx.font = '600 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `Total (${totalPieces} ${
      totalPieces === 1
        ? isFood
          ? 'producto'
          : 'pieza'
        : isFood
          ? 'productos'
          : 'piezas'
    })`,
    padding + 20,
    y + 40
  )

  ctx.textAlign = 'right'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 24px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `$${order.totalAmount.toLocaleString('es-MX')} MXN`,
    width - padding - 20,
    y + 42
  )
  ctx.textAlign = 'left'

  // Pie de página
  y += 102
  ctx.textAlign = 'center'
  ctx.fillStyle = '#6B7280'
  ctx.font = '500 12px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    'Gracias por su compra · Comprobante digital generado con Catálogo Exprés IA',
    width / 2,
    y
  )
  ctx.textAlign = 'left'

  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b)
      else reject(new Error('No se pudo exportar la imagen del comprobante.'))
    }, 'image/png')
  })

  const safeCustomer = order.customerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

  return {
    blob,
    dataUrl,
    filename: `nota-remision-${order.folio}-${safeCustomer || 'cliente'}.png`,
  }
}

function getTicketPngFilename(ticket: TicketData): string {
  switch (ticket.kind) {
    case 'SALE':
      return `ticket-${String(ticket.folio).padStart(4, '0')}.png`
    case 'COMANDA':
      return `comanda-${String(ticket.folio).padStart(4, '0')}.png`
    case 'PRECHECK':
      return `precuenta-${ticket.tableName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'mesa'}.png`
    case 'SHIFT_REPORT':
      return `corte-${ticket.reportType.toLowerCase()}-${ticket.shiftId.slice(0, 8)}.png`
  }
}

/**
 * Extiende el generador de comprobantes existente para exportar cualquier
 * ticket normalizado a PNG. Toma el texto de `formatTicketForWhatsApp` como
 * única fuente de contenido para mantener consistencia digital/térmica.
 */
export async function generateTicketPngBlob(
  ticket: TicketData,
  settings: StoreTicketSettings,
  options?: { paperWidth?: TicketPaperWidth; title?: string }
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  const paperWidth = options?.paperWidth ?? settings.ticketPaperWidth
  const width = paperWidth === '58mm' ? 420 : 600
  const padding = paperWidth === '58mm' ? 24 : 32
  const contentWidth = width - padding * 2
  const baseFontSize = paperWidth === '58mm' ? 15 : 17
  const lineHeight = Math.round(baseFontSize * 1.45)
  const scale = 2

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para el ticket.')
  }

  const rawText = formatTicketForWhatsApp(ticket, settings)
    .split('\n')
    .map((line) => line.replace(/\*/g, ''))

  const drawLines: Array<{
    text: string
    bold: boolean
    fontSize: number
    height: number
  }> = []

  rawText.forEach((line, index) => {
    if (!line.trim()) {
      drawLines.push({
        text: '',
        bold: false,
        fontSize: baseFontSize,
        height: Math.round(lineHeight * 0.6),
      })
      return
    }
    const isHeaderLine = index === 0
    const fontSize = isHeaderLine ? baseFontSize + 5 : baseFontSize
    const bold = isHeaderLine || line.startsWith('TOTAL') || line.startsWith('CORTE')
    ctx.font = `${bold ? '800' : '600'} ${fontSize}px "Courier New", monospace`
    const wrapped = wrapText(ctx, line, contentWidth)
    wrapped.forEach((wrappedLine) => {
      drawLines.push({
        text: wrappedLine,
        bold,
        fontSize,
        height: Math.round(fontSize * 1.45),
      })
    })
  })

  const headerHeight = 34
  const footerHeight = 26
  const contentHeight = drawLines.reduce((sum, line) => sum + line.height, 0)
  const height = headerHeight + contentHeight + footerHeight

  canvas.width = width * scale
  canvas.height = height * scale
  ctx.scale(scale, scale)

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#111827'
  ctx.fillRect(0, 0, width, 10)

  let y = headerHeight - 6
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  for (const line of drawLines) {
    if (line.text) {
      ctx.fillStyle = '#000000'
      ctx.font = `${line.bold ? '800' : '600'} ${line.fontSize}px "Courier New", monospace`
      ctx.fillText(line.text, padding, y)
    }
    y += line.height
  }

  ctx.strokeStyle = '#111827'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padding, height - 18)
  ctx.lineTo(width - padding, height - 18)
  ctx.stroke()

  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('No se pudo exportar la imagen del ticket.'))
    }, 'image/png')
  })

  return {
    blob,
    dataUrl,
    filename: getTicketPngFilename(ticket),
  }
}