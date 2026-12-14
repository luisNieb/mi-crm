import type { BusinessType } from '@/src/generated/prisma'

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
  totalAmount: number
  couponCode?: string | null
  discountAmount?: number
  notes?: string | null
  confirmedAt: string | null
  createdAt: string
  items: {
    productName: string
    color: string
    size: string
    quantity: number
    unitPrice: number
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

  // Calcular altura dinámica según cantidad de partidas y notas
  const baseHeaderHeight = 250
  const rowHeight = 58
  const itemsBlockHeight = Math.max(1, order.items.length) * rowHeight + 48
  const notesHeight = order.notes ? 72 : 0
  const discountAmount = order.discountAmount ?? 0
  const discountHeight = discountAmount > 0 ? 54 : 0
  const footerHeight = 165
  const height =
    baseHeaderHeight +
    itemsBlockHeight +
    notesHeight +
    discountHeight +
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

  if (order.customerPhone) {
    ctx.fillStyle = '#4B5563'
    ctx.font = '500 13px system-ui, -apple-system, sans-serif'
    ctx.fillText(`Tel: ${order.customerPhone}`, padding + 18, y + 73)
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
  for (const item of order.items) {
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

    y += 34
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

  // Cupón aplicado
  if (discountAmount > 0) {
    const subtotal = order.totalAmount + discountAmount
    ctx.fillStyle = '#ECFDF5'
    ctx.beginPath()
    ctx.roundRect(padding, y, contentWidth, 42, 10)
    ctx.fill()

    ctx.fillStyle = '#065F46'
    ctx.font = '700 13px system-ui, -apple-system, sans-serif'
    ctx.fillText(
      `Subtotal: $${subtotal.toLocaleString('es-MX')} MXN`,
      padding + 14,
      y + 26
    )

    ctx.textAlign = 'right'
    ctx.fillText(
      `Cupón ${order.couponCode ?? 'aplicado'}: -$${discountAmount.toLocaleString(
        'es-MX'
      )} MXN`,
      width - padding - 14,
      y + 26
    )
    ctx.textAlign = 'left'
    y += 54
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