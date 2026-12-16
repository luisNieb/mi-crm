import type { BusinessType } from '@/src/generated/prisma'

export interface FlyerStoreInfo {
  name: string
  slug: string
  businessType?: BusinessType
  whatsappNumber?: string | null
  primaryColor?: string | null
  logoUrl?: string | null
  wholesalePriceLabel?: string | null
}

export interface FlyerProductItem {
  id: string
  name: string
  retailPrice: number
  wholesalePrice: number
  processedImage: string | null
}

/**
 * Carga una imagen externa (Cloudinary) habilitando CORS para poder exportar el canvas a PNG.
 */
function loadImageCors(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/**
 * Dibuja una imagen cubriendo el rectángulo destino (similar a CSS object-cover) dentro de bordes redondeados.
 */
function drawRoundedCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.clip()

  const imgRatio = img.width / img.height
  const boxRatio = w / h

  let drawW = w
  let drawH = h
  let offsetX = x
  let offsetY = y

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio
    offsetX = x - (drawW - w) / 2
  } else {
    drawH = w / imgRatio
    offsetY = y - (drawH - h) / 2
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH)
  ctx.restore()
}

/**
 * Genera un Flyer vertical 1080x1920 (formato Historia/Estado) para 1 a 4 productos seleccionados.
 */
export async function generateStoryFlyerBlob(
  store: FlyerStoreInfo,
  products: FlyerProductItem[],
  catalogUrl: string,
  showWholesale = true
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  const items = products.slice(0, 4)
  if (items.length === 0) {
    throw new Error('Selecciona al menos 1 producto para generar el flyer.')
  }

  const W = 1080
  const H = 1920
  const brandColor = store.primaryColor || '#111827'

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para el flyer.')
  }

  // 1. Fondo con degradado suave basado en el color de marca
  const bgGrad = ctx.createLinearGradient(0, 0, W, H)
  bgGrad.addColorStop(0, brandColor)
  bgGrad.addColorStop(0.55, '#111827')
  bgGrad.addColorStop(1, '#030712')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, W, H)

  // Trama decorativa sutil superior
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
  ctx.beginPath()
  ctx.arc(W - 80, 140, 260, 0, Math.PI * 2)
  ctx.fill()

  // 2. Cabecera (Logo + Nombre de la tienda + Etiqueta)
  const logoImg = store.logoUrl ? await loadImageCors(store.logoUrl) : null
  let headerCenterY = 128

  if (logoImg) {
    const logoSize = 96
    const logoX = (W - logoSize) / 2
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.arc(W / 2, 108, logoSize / 2 + 4, 0, Math.PI * 2)
    ctx.fill()
    drawRoundedCoverImage(ctx, logoImg, logoX, 60, logoSize, logoSize, logoSize / 2)
    headerCenterY = 205
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 44px system-ui, -apple-system, sans-serif'
  ctx.fillText(store.name.toUpperCase(), W / 2, headerCenterY)

  // Pastilla superior dinámica según el giro del negocio
  const isFood = store.businessType === 'FOOD'
  const isApparelOrFootwear =
    store.businessType === 'CLOTHING' || store.businessType === 'FOOTWEAR'

  const badgeText = isFood
    ? items.length === 1
      ? '✨ DISPONIBLE HOY'
      : '✨ ESPECIALES DISPONIBLES'
    : isApparelOrFootwear
      ? items.length === 1
        ? '✨ MODELO DISPONIBLE'
        : '✨ NUEVOS MODELOS DISPONIBLES'
      : items.length === 1
        ? '✨ PRODUCTO DESTACADO'
        : '✨ NOVEDADES DISPONIBLES'
  ctx.font = '700 22px system-ui, -apple-system, sans-serif'
  const badgeW = ctx.measureText(badgeText).width + 56
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.beginPath()
  ctx.roundRect((W - badgeW) / 2, headerCenterY + 22, badgeW, 44, 22)
  ctx.fill()

  ctx.fillStyle = '#F9FAFB'
  ctx.fillText(badgeText, W / 2, headerCenterY + 51)
  ctx.textAlign = 'left'

  // 3. Cargar imágenes de los productos en paralelo
  const loadedImages = await Promise.all(
    items.map((item) => loadImageCors(item.processedImage))
  )

  // Área útil para tarjetas de producto
  const areaTop = logoImg ? 295 : 235
  const areaBottom = 1650
  const areaHeight = areaBottom - areaTop
  const marginX = 64
  const gap = 28
  const innerWidth = W - marginX * 2

  // Calcular rectángulos según cantidad (1, 2, 3 o 4 productos)
  type Box = { x: number; y: number; w: number; h: number }
  const boxes: Box[] = []

  if (items.length === 1) {
    boxes.push({ x: marginX, y: areaTop, w: innerWidth, h: areaHeight })
  } else if (items.length === 2) {
    const cardH = (areaHeight - gap) / 2
    boxes.push(
      { x: marginX, y: areaTop, w: innerWidth, h: cardH },
      { x: marginX, y: areaTop + cardH + gap, w: innerWidth, h: cardH }
    )
  } else if (items.length === 3) {
    const topH = areaHeight * 0.52
    const bottomH = areaHeight - topH - gap
    const halfW = (innerWidth - gap) / 2
    boxes.push(
      { x: marginX, y: areaTop, w: innerWidth, h: topH },
      { x: marginX, y: areaTop + topH + gap, w: halfW, h: bottomH },
      { x: marginX + halfW + gap, y: areaTop + topH + gap, w: halfW, h: bottomH }
    )
  } else {
    const halfW = (innerWidth - gap) / 2
    const halfH = (areaHeight - gap) / 2
    boxes.push(
      { x: marginX, y: areaTop, w: halfW, h: halfH },
      { x: marginX + halfW + gap, y: areaTop, w: halfW, h: halfH },
      { x: marginX, y: areaTop + halfH + gap, w: halfW, h: halfH },
      { x: marginX + halfW + gap, y: areaTop + halfH + gap, w: halfW, h: halfH }
    )
  }

  // 4. Pintar cada tarjeta de producto
  items.forEach((product, idx) => {
    const box = boxes[idx]
    const img = loadedImages[idx]

    // Tarjeta blanca con sombra suave
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 10
    ctx.fillStyle = '#FFFFFF'
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.w, box.h, 32)
    ctx.fill()
    ctx.restore()

    const infoBarH = items.length === 1 ? 185 : 148
    const imgH = box.h - infoBarH

    if (img) {
      // Recorte superior redondeado para la foto
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(box.x, box.y, box.w, imgH + 24, 32)
      ctx.clip()
      drawRoundedCoverImage(ctx, img, box.x, box.y, box.w, imgH, 0)
      ctx.restore()
    } else {
      ctx.fillStyle = '#F3F4F6'
      ctx.fillRect(box.x + 16, box.y + 16, box.w - 32, imgH - 24)
    }

    // Banda inferior de información y precios
    const textY = box.y + imgH + (items.length === 1 ? 56 : 44)
    const padCard = items.length === 1 ? 36 : 24

    ctx.fillStyle = '#111827'
    ctx.font =
      items.length === 1
        ? '800 38px system-ui, -apple-system, sans-serif'
        : '800 28px system-ui, -apple-system, sans-serif'

    // Recortar nombre si excede el ancho de la tarjeta
    let displayName = product.name
    const maxTextW = box.w - padCard * 2
    while (
      ctx.measureText(displayName).width > maxTextW &&
      displayName.length > 4
    ) {
      displayName = `${displayName.slice(0, -2)}…`
    }
    ctx.fillText(displayName, box.x + padCard, textY)

    // Precios (Menudeo y Mayoreo)
    const priceY = textY + (items.length === 1 ? 66 : 52)
    ctx.fillStyle = brandColor
    ctx.font =
      items.length === 1
        ? '900 46px system-ui, -apple-system, sans-serif'
        : '900 32px system-ui, -apple-system, sans-serif'
    const retailText = `$${product.retailPrice.toLocaleString('es-MX')}`
    ctx.fillText(retailText, box.x + padCard, priceY)

    if (showWholesale && product.wholesalePrice > 0) {
      const retailWidth = ctx.measureText(retailText).width
      const pillX = box.x + padCard + retailWidth + 16
      const secondaryLabel = store.wholesalePriceLabel?.trim() || 'Mayoreo'
      const pillText = `${secondaryLabel} $${product.wholesalePrice.toLocaleString('es-MX')}`

      ctx.font =
        items.length === 1
          ? '700 24px system-ui, -apple-system, sans-serif'
          : '700 19px system-ui, -apple-system, sans-serif'
      const pillW = ctx.measureText(pillText).width + 24
      const pillH = items.length === 1 ? 42 : 34

      if (pillX + pillW <= box.x + box.w - padCard) {
        ctx.fillStyle = '#ECFDF5'
        ctx.beginPath()
        ctx.roundRect(pillX, priceY - pillH + 8, pillW, pillH, 12)
        ctx.fill()

        ctx.fillStyle = '#047857'
        ctx.fillText(pillText, pillX + 12, priceY - 2)
      }
    }
  })

  // 5. Pie de llamada a la acción (Link del catálogo + WhatsApp)
  const footerY = 1690
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.beginPath()
  ctx.roundRect(marginX, footerY, innerWidth, 165, 28)
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#D1D5DB'
  ctx.font = '600 24px system-ui, -apple-system, sans-serif'
  ctx.fillText('📲 Pide por WhatsApp o mira todo el catálogo en:', W / 2, footerY + 52)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 30px system-ui, -apple-system, sans-serif'
  const cleanUrl = catalogUrl.replace(/^https?:\/\//, '')
  ctx.fillText(cleanUrl, W / 2, footerY + 98)

  if (store.whatsappNumber) {
    ctx.fillStyle = '#6EE7B7'
    ctx.font = '700 24px system-ui, -apple-system, sans-serif'
    ctx.fillText(`WhatsApp: ${store.whatsappNumber}`, W / 2, footerY + 138)
  }
  ctx.textAlign = 'left'

  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b)
      else reject(new Error('No se pudo exportar la imagen del flyer.'))
    }, 'image/png')
  })

  return {
    blob,
    dataUrl,
    filename: `flyer-historia-${store.slug}-${items.length}p.png`,
  }
}