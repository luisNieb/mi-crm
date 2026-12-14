import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'

export interface CouponFlyerParams {
  storeName: string
  storeSlug: string
  code: string
  discountType: 'PERCENT' | 'FIXED'
  value: number
  minOrderAmount?: number | null
  expiresAt?: string | Date | null
}

const WIDTH = 1080
const HEIGHT = 1920
const FONT_FAMILY =
  'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

function formatNumber(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0
  if (Number.isInteger(safeValue)) {
    return safeValue.toLocaleString('es-MX')
  }
  return safeValue.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatMexicoDate(value: string | Date | null | undefined): string | null {
  if (!value) return null

  let date: Date
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null
    // Una fecha sin hora representa el día calendario elegido en México.
    date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? new Date(`${trimmed}T12:00:00-06:00`)
      : new Date(trimmed)
  } else {
    date = value
  }

  if (Number.isNaN(date.getTime())) return null

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MEXICO_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date)

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''

  const day = pick('day')
  const month = pick('month')
  const year = pick('year')
  if (!day || !month || !year) return null

  return `${day}/${month}/${year}`
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
  glow.addColorStop(0, color)
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
}

function applyFittedFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  options: {
    maxWidth: number
    maxSize: number
    minSize: number
    weight: number
  }
): number {
  let size = options.maxSize
  while (size > options.minSize) {
    ctx.font = `${options.weight} ${size}px ${FONT_FAMILY}`
    if (ctx.measureText(text).width <= options.maxWidth) return size
    size -= 2
  }
  ctx.font = `${options.weight} ${options.minSize}px ${FONT_FAMILY}`
  return options.minSize
}

function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y)
}

/**
 * Genera un flyer vertical 1080x1920 (formato historia 9:16) en PNG para un
 * cupón promocional, usando únicamente Canvas HTML5.
 */
export async function generateCouponFlyerBlob(
  params: CouponFlyerParams
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para el flyer.')
  }

  const code = (params.code || 'CUPON').trim().toUpperCase()
  const valueText = formatNumber(params.value)
  const amountText =
    params.discountType === 'PERCENT' ? `${valueText}%` : `$${valueText}`
  const offerSubtitle =
    params.discountType === 'PERCENT'
      ? 'DE DESCUENTO'
      : 'MXN DE DESCUENTO'

  // Fondo degradado moderno de alto contraste
  const background = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT)
  background.addColorStop(0, '#0B1026')
  background.addColorStop(0.42, '#312E81')
  background.addColorStop(0.76, '#7E22CE')
  background.addColorStop(1, '#9D174D')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  drawGlow(ctx, 930, 180, 560, 'rgba(251, 191, 36, 0.42)')
  drawGlow(ctx, 90, 1480, 680, 'rgba(56, 189, 248, 0.24)')
  drawGlow(ctx, 980, 1760, 520, 'rgba(244, 114, 182, 0.32)')

  // Círculos decorativos muy sutiles
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(980, 210, 230, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(40, 1640, 300, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // Encabezado: etiqueta promocional
  const badgeText = 'PROMOCIÓN ESPECIAL'
  ctx.font = `800 25px ${FONT_FAMILY}`
  const badgeWidth = Math.min(
    660,
    Math.max(360, ctx.measureText(badgeText).width + 92)
  )
  ctx.save()
  ctx.fillStyle = 'rgba(253, 224, 71, 0.14)'
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.roundRect((WIDTH - badgeWidth) / 2, 112, badgeWidth, 58, 29)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  ctx.fillStyle = '#FDE047'
  drawCenteredText(ctx, badgeText, WIDTH / 2, 142)

  // Encabezado: nombre de la tienda
  const storeName = (params.storeName || 'Catálogo Exprés IA').trim()
  applyFittedFont(ctx, storeName, {
    maxWidth: 900,
    maxSize: 64,
    minSize: 34,
    weight: 800,
  })
  ctx.fillStyle = '#FFFFFF'
  drawCenteredText(ctx, storeName, WIDTH / 2, 272)

  // Línea de acento
  ctx.fillStyle = '#FDE047'
  ctx.beginPath()
  ctx.roundRect(WIDTH / 2 - 62, 326, 124, 7, 4)
  ctx.fill()

  // Oferta principal protagonista
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)'
  ctx.shadowBlur = 32
  ctx.shadowOffsetY = 12
  applyFittedFont(ctx, amountText, {
    maxWidth: 920,
    maxSize: 230,
    minSize: 110,
    weight: 900,
  })
  ctx.fillStyle = '#FFFFFF'
  drawCenteredText(ctx, amountText, WIDTH / 2, 556)
  ctx.restore()

  applyFittedFont(ctx, offerSubtitle, {
    maxWidth: 860,
    maxSize: 58,
    minSize: 34,
    weight: 800,
  })
  ctx.fillStyle = '#FDE047'
  drawCenteredText(ctx, offerSubtitle, WIDTH / 2, 724)

  // Caja central estilo ticket con borde punteado
  const ticketX = 100
  const ticketY = 850
  const ticketWidth = WIDTH - ticketX * 2
  const ticketHeight = 400

  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 50
  ctx.shadowOffsetY = 24
  ctx.fillStyle = '#FFFDF5'
  ctx.beginPath()
  ctx.roundRect(ticketX, ticketY, ticketWidth, ticketHeight, 42)
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.setLineDash([18, 14])
  ctx.strokeStyle = '#D97706'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(
    ticketX + 18,
    ticketY + 18,
    ticketWidth - 36,
    ticketHeight - 36,
    28
  )
  ctx.stroke()
  ctx.restore()

  const ticketLegend = 'USA ESTE CÓDIGO EN TU PEDIDO'
  applyFittedFont(ctx, ticketLegend, {
    maxWidth: 760,
    maxSize: 29,
    minSize: 20,
    weight: 800,
  })
  ctx.fillStyle = '#6B7280'
  drawCenteredText(ctx, ticketLegend, WIDTH / 2, 982)

  applyFittedFont(ctx, code, {
    maxWidth: 760,
    maxSize: 92,
    minSize: 40,
    weight: 900,
  })
  ctx.fillStyle = '#0F172A'
  drawCenteredText(ctx, code, WIDTH / 2, 1112)

  // Condiciones automáticas (solo si aplican)
  const conditions: string[] = []
  if (
    typeof params.minOrderAmount === 'number' &&
    Number.isFinite(params.minOrderAmount) &&
    params.minOrderAmount > 0
  ) {
    conditions.push(
      `Compra mínima: $${formatNumber(params.minOrderAmount)}`
    )
  }

  const expiration = formatMexicoDate(params.expiresAt)
  if (expiration) {
    conditions.push(`Válido hasta el ${expiration}`)
  }

  if (conditions.length > 0) {
    const startY = conditions.length === 1 ? 1385 : 1358
    conditions.forEach((condition, index) => {
      applyFittedFont(ctx, condition, {
        maxWidth: 880,
        maxSize: 36,
        minSize: 24,
        weight: 600,
      })
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
      drawCenteredText(
        ctx,
        condition,
        WIDTH / 2,
        startY + index * 62
      )
    })
  }

  // Pie con llamado a la acción y enlace del catálogo
  const ctaText = 'Pide directo en nuestro catálogo:'
  applyFittedFont(ctx, ctaText, {
    maxWidth: 880,
    maxSize: 36,
    minSize: 24,
    weight: 600,
  })
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
  drawCenteredText(ctx, ctaText, WIDTH / 2, 1618)

  const origin =
    typeof window !== 'undefined' ? window.location.origin : ''
  const slug = (params.storeSlug || '').replace(/^\/+/, '')
  const catalogUrl = `${origin}/${slug}`

  applyFittedFont(ctx, catalogUrl, {
    maxWidth: 800,
    maxSize: 40,
    minSize: 22,
    weight: 800,
  })
  const urlWidth = ctx.measureText(catalogUrl).width
  const pillWidth = Math.min(940, Math.max(360, urlWidth + 84))

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.roundRect((WIDTH - pillWidth) / 2, 1682, pillWidth, 84, 42)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = '#FDE047'
  drawCenteredText(ctx, catalogUrl, WIDTH / 2, 1725)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('No se pudo generar el flyer del cupón.'))
    }, 'image/png')
  })
}
