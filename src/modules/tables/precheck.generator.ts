import { MEXICO_TIME_ZONE, getMexicoDateKey } from '@/src/lib/date-mx'
import { formatSelectedAddonsInline } from '@/src/lib/addons'

export interface PrecheckStoreInfo {
  name: string
  brandColor?: string | null
}

export interface PrecheckItemData {
  id?: string
  productName: string
  variantLabel?: string | null
  quantity: number
  unitPrice: number
  roundNumber: number
  notes?: string | null
  selectedAddons?: Array<{ id: string; name: string; price: number }>
  addonsTotal?: number
  status?: string
}

export interface PrecheckSessionData {
  tableName: string
  guestName?: string | null
  guestsCount?: number
  openedByName?: string | null
  openedAt?: string | null
  items: PrecheckItemData[]
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function formatMoney(value: number): string {
  return value.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

function wrapPlainText(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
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

function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let trimmed = text
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return `${trimmed}…`
}

/**
 * Genera una Pre-cuenta en PNG de alta nitidez (2x) lista para descargar o
 * compartir. Excluye las partidas canceladas y no tiene validez fiscal.
 */
export async function generatePrecheckPngBlob(
  store: PrecheckStoreInfo,
  session: PrecheckSessionData
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  const width = 760
  const padding = 44
  const contentWidth = width - padding * 2
  const accentColor = store.brandColor || '#111827'
  const now = new Date()

  const dateLabel = new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(now)
  const timeLabel = new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now)
  const dateTimeLabel = `${dateLabel} · ${timeLabel}`

  const activeItems = session.items.filter(
    (item) => item.status !== 'CANCELLED' && item.quantity > 0
  )

  const roundMap = new Map<number, PrecheckItemData[]>()
  for (const item of activeItems) {
    const round = roundMap.get(item.roundNumber) ?? []
    round.push(item)
    roundMap.set(item.roundNumber, round)
  }

  const rounds = Array.from(roundMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([roundNumber, roundItems]) => {
      const items = roundItems.map((item) => {
        const nameLines = wrapPlainText(item.productName || 'Producto', 40)
        const detailParts: string[] = []
        if (item.variantLabel?.trim()) detailParts.push(item.variantLabel.trim())
        if (item.selectedAddons && item.selectedAddons.length > 0) {
          detailParts.push(formatSelectedAddonsInline(item.selectedAddons))
        }
        if (item.notes?.trim()) detailParts.push(`Nota: ${item.notes.trim()}`)
        const detailLines =
          detailParts.length > 0
            ? wrapPlainText(detailParts.join(' · '), 56)
            : []
        const lineTotal = roundMoney(
          Math.max(0, item.unitPrice) * Math.max(0, item.quantity)
        )
        const height =
          14 + nameLines.length * 20 + detailLines.length * 16 + 10
        return { item, nameLines, detailLines, lineTotal, height }
      })

      const subtotal = roundMoney(
        items.reduce((sum, entry) => sum + entry.lineTotal, 0)
      )
      const height =
        30 + 8 + items.reduce((sum, entry) => sum + entry.height, 0) + 6

      return { roundNumber, items, subtotal, height }
    })

  const total = roundMoney(
    rounds.reduce((sum, round) => sum + round.subtotal, 0)
  )

  const metaTop = 92
  const metaHeight = 116
  const afterMeta = metaTop + metaHeight + 18
  const tableHeaderHeight = 32
  const roundsHeight =
    rounds.length > 0
      ? rounds.reduce((sum, round) => sum + round.height, 0)
      : 60
  const totalTop = afterMeta + tableHeaderHeight + roundsHeight + 10
  const height = totalTop + 70 + 76

  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para la pre-cuenta.')
  }

  ctx.scale(scale, scale)

  // Fondo blanco y franja de marca
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = accentColor
  ctx.fillRect(0, 0, width, 14)

  // Encabezado
  ctx.fillStyle = '#111827'
  ctx.font = '800 28px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    fitCanvasText(ctx, store.name, contentWidth - 230),
    padding,
    56
  )

  ctx.textAlign = 'right'
  ctx.fillStyle = '#6B7280'
  ctx.font = '700 13px system-ui, -apple-system, sans-serif'
  ctx.fillText('PRE-CUENTA', width - padding, 48)

  ctx.fillStyle = '#B45309'
  ctx.font = '800 12px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    'No válido como comprobante de pago',
    width - padding,
    72
  )
  ctx.textAlign = 'left'

  // Caja de datos de la mesa
  ctx.fillStyle = '#F9FAFB'
  ctx.strokeStyle = '#E5E7EB'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(padding, metaTop, contentWidth, metaHeight, 14)
  ctx.fill()
  ctx.stroke()

  const leftX = padding + 18
  const rightX = width - padding - 18
  const contentLabelMax = contentWidth - 36
  const metaColumnWidth = Math.floor(contentLabelMax / 2) - 12

  ctx.fillStyle = '#6B7280'
  ctx.font = '700 11px system-ui, -apple-system, sans-serif'
  ctx.fillText('MESA', leftX, metaTop + 24)
  ctx.textAlign = 'right'
  ctx.fillText('MESERO', rightX, metaTop + 24)
  ctx.textAlign = 'left'

  ctx.fillStyle = '#111827'
  ctx.font = '700 16px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    fitCanvasText(ctx, session.tableName || 'Mesa', metaColumnWidth),
    leftX,
    metaTop + 45
  )
  ctx.textAlign = 'right'
  ctx.fillText(
    fitCanvasText(
      ctx,
      session.openedByName?.trim() || '—',
      metaColumnWidth
    ),
    rightX,
    metaTop + 45
  )
  ctx.textAlign = 'left'

  ctx.fillStyle = '#6B7280'
  ctx.font = '700 11px system-ui, -apple-system, sans-serif'
  ctx.fillText('REFERENCIA', leftX, metaTop + 74)
  ctx.textAlign = 'right'
  ctx.fillText('FECHA Y HORA', rightX, metaTop + 74)
  ctx.textAlign = 'left'

  const guestLabel = session.guestName?.trim() || 'Sin referencia'
  const guestsSuffix =
    typeof session.guestsCount === 'number' && session.guestsCount > 0
      ? ` · ${session.guestsCount} ${
          session.guestsCount === 1 ? 'persona' : 'personas'
        }`
      : ''

  ctx.fillStyle = '#111827'
  ctx.font = '600 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    fitCanvasText(ctx, `${guestLabel}${guestsSuffix}`, metaColumnWidth),
    leftX,
    metaTop + 95
  )

  ctx.textAlign = 'right'
  ctx.fillText(
    fitCanvasText(ctx, dateTimeLabel, metaColumnWidth),
    rightX,
    metaTop + 95
  )
  ctx.textAlign = 'left'

  // Encabezado de tabla
  let y = afterMeta
  ctx.fillStyle = '#6B7280'
  ctx.font = '700 12px system-ui, -apple-system, sans-serif'
  ctx.fillText('CANT.', padding, y)
  ctx.fillText('DESCRIPCIÓN', padding + 64, y)
  ctx.textAlign = 'right'
  ctx.fillText('IMPORTE', width - padding, y)
  ctx.textAlign = 'left'

  ctx.strokeStyle = '#D1D5DB'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(padding, y + 14)
  ctx.lineTo(width - padding, y + 14)
  ctx.stroke()
  y += tableHeaderHeight

  // Partidas agrupadas por ronda
  if (rounds.length === 0) {
    ctx.fillStyle = '#6B7280'
    ctx.font = '500 13px system-ui, -apple-system, sans-serif'
    ctx.fillText('No hay partidas activas en esta cuenta.', padding, y + 28)
    y += 60
  } else {
    for (const round of rounds) {
      ctx.fillStyle = '#F3F4F6'
      ctx.beginPath()
      ctx.roundRect(padding, y, contentWidth, 30, 8)
      ctx.fill()

      ctx.fillStyle = '#374151'
      ctx.font = '700 12px system-ui, -apple-system, sans-serif'
      ctx.fillText(`Ronda #${round.roundNumber}`, padding + 12, y + 20)

      ctx.textAlign = 'right'
      ctx.fillText(
        `$${formatMoney(round.subtotal)}`,
        width - padding - 12,
        y + 20
      )
      ctx.textAlign = 'left'
      y += 38

      for (const entry of round.items) {
        const top = y

        ctx.fillStyle = '#111827'
        ctx.font = '800 15px system-ui, -apple-system, sans-serif'
        ctx.fillText(
          String(entry.item.quantity),
          padding + 10,
          top + 26
        )

        ctx.font = '700 15px system-ui, -apple-system, sans-serif'
        entry.nameLines.forEach((line, index) => {
          ctx.fillText(line, padding + 64, top + 26 + index * 20)
        })

        if (entry.detailLines.length > 0) {
          ctx.fillStyle = '#6B7280'
          ctx.font = '500 12px system-ui, -apple-system, sans-serif'
          const detailStart =
            top + 26 + entry.nameLines.length * 20 - 3
          entry.detailLines.forEach((line, index) => {
            ctx.fillText(line, padding + 64, detailStart + index * 16)
          })
        }

        ctx.textAlign = 'right'
        ctx.fillStyle = '#111827'
        ctx.font = '700 15px system-ui, -apple-system, sans-serif'
        ctx.fillText(
          `$${formatMoney(entry.lineTotal)}`,
          width - padding,
          top + 26
        )
        ctx.textAlign = 'left'

        const bottom = top + entry.height
        ctx.strokeStyle = '#F3F4F6'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(padding, bottom)
        ctx.lineTo(width - padding, bottom)
        ctx.stroke()
        y += entry.height
      }

      y += 6
    }
  }

  // Total acumulado
  const totalBoxTop = y + 10
  ctx.fillStyle = '#111827'
  ctx.beginPath()
  ctx.roundRect(padding, totalBoxTop, contentWidth, 70, 14)
  ctx.fill()

  ctx.fillStyle = '#D1D5DB'
  ctx.font = '600 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    'Total acumulado',
    padding + 20,
    totalBoxTop + 42
  )

  ctx.textAlign = 'right'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 24px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `$${formatMoney(total)} MXN`,
    width - padding - 20,
    totalBoxTop + 44
  )

  // Leyenda final
  const footerTop = totalBoxTop + 70
  ctx.textAlign = 'center'
  ctx.fillStyle = '#4B5563'
  ctx.font = '600 13px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    'Propina no incluida · Gracias por su preferencia',
    width / 2,
    footerTop + 32
  )

  ctx.fillStyle = '#9CA3AF'
  ctx.font = '500 11px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    'Pre-cuenta generada con Catálogo Exprés IA · No válido como comprobante de pago',
    width / 2,
    footerTop + 52
  )
  ctx.textAlign = 'left'

  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('No se pudo exportar la imagen de la pre-cuenta.'))
    }, 'image/png')
  })

  const safeTable = (session.tableName || 'mesa')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

  return {
    blob,
    dataUrl,
    filename: `precuenta-${safeTable || 'mesa'}-${getMexicoDateKey(now)}.png`,
  }
}
