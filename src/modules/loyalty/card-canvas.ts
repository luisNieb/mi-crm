import {
  calculateLoyaltyProgress,
  getRewardSummary,
  loyaltyUnitLabel,
} from './loyalty.progress'
import { formatPhone } from './loyalty.phone'
import type { LoyaltyType } from './loyalty.types'

export interface LoyaltyCardCanvasCustomer {
  displayName?: string
  name?: string
  phone: string
  stampsCount: number
  pointsBalance: number
}

export interface LoyaltyCardCanvasInput {
  storeName: string
  primaryColor: string
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  rewardDescription: string | null
  rewardDiscount: number
  customer: LoyaltyCardCanvasCustomer
}

type Rgb = [number, number, number]

function parseHexColor(hex: string): Rgb {
  const cleaned = hex.trim().replace('#', '')
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ]
  }
  return [17, 24, 39]
}

function rgbToCss([r, g, b]: Rgb, alpha = 1): string {
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function mixColor(a: Rgb, b: Rgb, amount: number): Rgb {
  const t = Math.min(1, Math.max(0, amount))
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ]
}

function luminance([r, g, b]: Rgb): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)

  const visible = lines.slice(0, maxLines)
  if (lines.length > maxLines) {
    const last = visible[visible.length - 1]
    visible[visible.length - 1] = `${last.slice(0, Math.max(0, last.length - 1))}…`
  }

  visible.forEach((line, index) => {
    ctx.fillText(line, x, y + index * lineHeight)
  })
  return visible.length
}

export function drawLoyaltyCardCanvas(
  input: LoyaltyCardCanvasInput
): HTMLCanvasElement {
  const width = 1080
  const height = 1350
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar el lienzo de la tarjeta.')

  const base = parseHexColor(input.primaryColor)
  const isLight = luminance(base) > 0.62
  const topColor = isLight
    ? mixColor(base, [15, 23, 42], 0.72)
    : mixColor(base, [0, 0, 0], 0.28)
  const bottomColor = mixColor(topColor, [0, 0, 0], 0.55)

  const gradient = ctx.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, rgbToCss(topColor))
  gradient.addColorStop(1, rgbToCss(bottomColor))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  // Círculos decorativos sutiles
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
  ctx.beginPath()
  ctx.arc(width - 80, 60, 280, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
  ctx.beginPath()
  ctx.arc(40, height - 100, 320, 0, Math.PI * 2)
  ctx.fill()

  const padding = 72
  const contentWidth = width - padding * 2

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
  ctx.font = '700 24px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText('TARJETA DE LEALTAD', padding, 92)

  ctx.fillStyle = '#ffffff'
  let storeFontSize = 54
  ctx.font = `800 ${storeFontSize}px system-ui, -apple-system, Segoe UI, sans-serif`
  while (
    ctx.measureText(input.storeName).width > contentWidth &&
    storeFontSize > 30
  ) {
    storeFontSize -= 2
    ctx.font = `800 ${storeFontSize}px system-ui, -apple-system, Segoe UI, sans-serif`
  }
  ctx.fillText(input.storeName, padding, 162)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.fillRect(padding, 198, contentWidth, 2)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)'
  ctx.font = '700 22px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText('TITULAR', padding, 252)

  ctx.fillStyle = '#ffffff'
  const holderName =
    input.customer.displayName ?? input.customer.name ?? 'Cliente'
  let holderFontSize = 52
  ctx.font = `800 ${holderFontSize}px system-ui, -apple-system, Segoe UI, sans-serif`
  while (
    ctx.measureText(holderName).width > contentWidth &&
    holderFontSize > 28
  ) {
    holderFontSize -= 2
    ctx.font = `800 ${holderFontSize}px system-ui, -apple-system, Segoe UI, sans-serif`
  }
  ctx.fillText(holderName, padding, 312)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.font = '500 32px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(`Tel. ${formatPhone(input.customer.phone)}`, padding, 360)

  const progress = calculateLoyaltyProgress({
    loyaltyType: input.loyaltyType,
    target: input.loyaltyTarget,
    stampsCount: input.customer.stampsCount,
    pointsBalance: input.customer.pointsBalance,
  })

  // Panel de progreso
  const panelX = padding
  const panelY = 410
  const panelW = contentWidth
  const panelH = 440
  roundRectPath(ctx, panelX, panelY, panelW, panelH, 36)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
  ctx.font = '700 24px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText('MI PROGRESO', panelX + 40, panelY + 64)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 30px system-ui, -apple-system, Segoe UI, sans-serif'
  const progressCountLabel =
    input.loyaltyType === 'STAMPS'
      ? `${progress.current} de ${progress.target} sellos`
      : `${progress.current} de ${progress.target} puntos`
  ctx.fillText(progressCountLabel, panelX + panelW - 40, panelY + 64)
  ctx.textAlign = 'left'

  if (input.loyaltyType === 'STAMPS') {
    const target = progress.target
    const cols = target <= 10 ? 5 : 10
    const rows = Math.ceil(target / cols)
    const gap = 16
    const areaWidth = panelW - 80
    const maxAreaHeight = 230
    const cellFromWidth = (areaWidth - gap * (cols - 1)) / cols
    const cellFromHeight = (maxAreaHeight - gap * (rows - 1)) / rows
    const cellSize = Math.max(16, Math.min(92, cellFromWidth, cellFromHeight))
    const gridWidth = cols * cellSize + (cols - 1) * gap
    const gridHeight = rows * cellSize + (rows - 1) * gap
    const startX = panelX + (panelW - gridWidth) / 2
    const startY = panelY + 104 + Math.max(0, (230 - gridHeight) / 2)

    const filled = Math.min(progress.current, target)
    for (let index = 0; index < target; index += 1) {
      const col = index % cols
      const row = Math.floor(index / cols)
      const x = startX + col * (cellSize + gap)
      const y = startY + row * (cellSize + gap)
      const isFilled = index < filled

      roundRectPath(ctx, x, y, cellSize, cellSize, cellSize * 0.24)
      if (isFilled) {
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.fillStyle = rgbToCss(topColor)
        ctx.font = `800 ${Math.max(12, Math.round(cellSize * 0.48))}px system-ui, -apple-system, Segoe UI, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('✓', x + cellSize / 2, y + cellSize / 2 + 1)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
  } else {
    const barX = panelX + 40
    const barY = panelY + 168
    const barW = panelW - 80
    const barH = 38
    roundRectPath(ctx, barX, barY, barW, barH, barH / 2)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.fill()
    if (progress.ratio > 0) {
      const fillW = Math.max(barH, barW * progress.ratio)
      roundRectPath(ctx, barX, barY, fillW, barH, barH / 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
    ctx.font = '600 26px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(
      `${progress.current} puntos acumulados`,
      barX,
      barY + 96
    )
  }

  ctx.textAlign = 'left'
  ctx.fillStyle = progress.isRewardReady ? '#fef08a' : '#ffffff'
  ctx.font = '800 36px system-ui, -apple-system, Segoe UI, sans-serif'
  const statusText = progress.isRewardReady
    ? '¡Tu recompensa está lista!'
    : `Te faltan ${progress.remaining} ${loyaltyUnitLabel(
        progress.type,
        progress.remaining
      )} para tu recompensa`
  ctx.fillText(statusText, padding, 940)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)'
  ctx.font = '700 22px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText('RECOMPENSA', padding, 1002)

  const reward = getRewardSummary({
    loyaltyType: input.loyaltyType,
    rewardDescription: input.rewardDescription,
    rewardDiscount: input.rewardDiscount,
  })
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 38px system-ui, -apple-system, Segoe UI, sans-serif'
  drawWrappedText(ctx, reward, padding, 1054, contentWidth, 46, 2)

  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)'
  ctx.font = '500 26px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(
    'Presenta esta tarjeta en tu próxima compra',
    padding,
    height - 68
  )

  return canvas
}

export async function generateLoyaltyCardPng(
  input: LoyaltyCardCanvasInput
): Promise<Blob> {
  const canvas = drawLoyaltyCardCanvas(input)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('No se pudo generar la tarjeta PNG.'))
    }, 'image/png')
  })
}

export function downloadLoyaltyCardPng(input: LoyaltyCardCanvasInput) {
  return generateLoyaltyCardPng(input).then((blob) => {
    const url = URL.createObjectURL(blob)
    const safeStore = input.storeName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    const safeCustomer = (
      input.customer.displayName ??
      input.customer.name ??
      'cliente'
    )
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `tarjeta-${safeStore || 'tienda'}-${
      safeCustomer || 'cliente'
    }.png`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}
