export interface PrepareImageForUploadOptions {
  removeBg: boolean
  /** Progreso global 0-100 (pre-resize + remoción de fondo local). */
  onProgress?: (pct: number) => void
  /** Se invoca cuando la remoción de fondo falla y se usa la foto original. */
  onWarning?: (message: string) => void
  /** Tiempo máximo para la segmentación local antes de usar el fallback. */
  timeoutMs?: number
}

export interface PreparedProductImage {
  /** Original pre-redimensionado a WebP (máx. 1000 px, calidad 0.9). */
  originalFile: Blob
  /** Recorte con fondo transparente en WebP, o null si no se generó. */
  cutoutBlob: Blob | null
  hasTransparentBg: boolean
  warning?: string | null
}

export const IMAGE_STUDIO_MAX_SIDE = 1000
export const IMAGE_STUDIO_QUALITY = 0.9
export const IMAGE_STUDIO_BG_TIMEOUT_MS = 25_000
export const IMAGE_STUDIO_FALLBACK_WARNING =
  'No se pudo recortar el fondo de esta foto; se conservará la imagen original optimizada.'

interface DecodedImage {
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}

async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: 'from-image',
      })
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      }
    } catch {
      // Algunos navegadores antiguos no aceptan opciones; probamos sin ellas.
      const bitmap = await createImageBitmap(blob)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      }
    }
  }

  // Fallback para navegadores sin createImageBitmap.
  const objectUrl = URL.createObjectURL(blob)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Archivo de imagen inválido'))
      img.src = objectUrl
    })
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      close: () => undefined,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
          return
        }

        // Si el navegador no soporta WebP desde canvas, conservamos PNG para
        // no perder transparencia en el recorte.
        if (mimeType !== 'image/png') {
          canvas.toBlob((pngBlob) => {
            if (pngBlob) resolve(pngBlob)
            else reject(new Error('No se pudo preparar la imagen'))
          }, 'image/png')
          return
        }

        reject(new Error('No se pudo preparar la imagen'))
      },
      mimeType,
      quality
    )
  })
}

async function renderToWebpBlob(
  source: Blob,
  maxSide: number,
  quality: number
): Promise<Blob> {
  const decoded = await decodeImage(source)

  try {
    const longestSide = Math.max(decoded.width, decoded.height)
    const scale =
      longestSide > maxSide && longestSide > 0 ? maxSide / longestSide : 1
    const width = Math.max(1, Math.round(decoded.width * scale))
    const height = Math.max(1, Math.round(decoded.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('No se pudo preparar la imagen')
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(decoded.source, 0, 0, width, height)

    return await canvasToBlob(canvas, 'image/webp', quality)
  } finally {
    decoded.close()
  }
}

/**
 * Pre-redimensiona la foto en el dispositivo (máx. 1000 px del lado más largo)
 * y la exporta como WebP ligero antes de subirla o pasarla a la IA local.
 */
export async function resizeImageForStudio(
  file: Blob,
  maxSide = IMAGE_STUDIO_MAX_SIDE,
  quality = IMAGE_STUDIO_QUALITY
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('No se pudo preparar la imagen')
  }
  return renderToWebpBlob(file, maxSide, quality)
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise

  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs)
  })

  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

/**
 * Remueve el fondo localmente con @imgly/background-removal.
 * El paquete (y ONNX/WASM) solo se descarga con el import dinámico cuando el
 * comerciante realmente usa la función, nunca en el bundle inicial ni SSR.
 */
export async function removeBackgroundFromImage(
  source: Blob,
  options: {
    onProgress?: (pct: number) => void
    timeoutMs?: number
  } = {}
): Promise<Blob> {
  const { onProgress, timeoutMs = IMAGE_STUDIO_BG_TIMEOUT_MS } = options
  let lastReported = -1
  let active = true

  const report = (pct: number) => {
    if (!active) return
    const clamped = Math.max(0, Math.min(100, Math.round(pct)))
    if (clamped <= lastReported) return
    lastReported = clamped
    onProgress?.(clamped)
  }

  report(0)

  const { removeBackground } = await import('@imgly/background-removal')

  let cutout: Blob
  try {
    cutout = await withTimeout(
      removeBackground(source, {
        // Modelo cuantizado (~40 MB): mucho más ligero para móviles.
        model: 'isnet_quint8',
        output: { format: 'image/webp', quality: IMAGE_STUDIO_QUALITY },
        progress: (_key, current, total) => {
          if (total > 0) {
            const ratio = Math.min(1, Math.max(0, current / total))
            report(ratio * 100)
          }
        },
      }),
      timeoutMs,
      'La remoción de fondo tardó demasiado'
    )
  } catch (error) {
    active = false
    throw error
  }

  active = false

  if (!cutout || cutout.size === 0) {
    throw new Error('La remoción de fondo devolvió una imagen vacía')
  }

  // Garantizamos siempre WebP 0.9 con transparencia, incluso si el entorno
  // devolvió otro formato.
  const finalBlob =
    cutout.type === 'image/webp'
      ? cutout
      : await renderToWebpBlob(cutout, IMAGE_STUDIO_MAX_SIDE, IMAGE_STUDIO_QUALITY)

  onProgress?.(100)
  return finalBlob
}

/**
 * Prepara una foto de producto para subirla a Cloudinary:
 * 1. Pre-redimensiona a máx. 1000 px en WebP (rápido en móvil).
 * 2. Opcionalmente quita el fondo localmente con IA gratis.
 * 3. Si la IA falla o excede el timeout, hace fallback a la foto original.
 */
export async function prepareImageForUpload(
  file: File,
  options: PrepareImageForUploadOptions
): Promise<PreparedProductImage> {
  const { removeBg, onProgress, onWarning, timeoutMs } = options

  onProgress?.(0)
  const originalFile = await resizeImageForStudio(file)
  onProgress?.(removeBg ? 10 : 100)

  if (!removeBg) {
    return {
      originalFile,
      cutoutBlob: null,
      hasTransparentBg: false,
      warning: null,
    }
  }

  try {
    const cutoutBlob = await removeBackgroundFromImage(originalFile, {
      timeoutMs,
      onProgress: (pct) => {
        onProgress?.(Math.round(10 + (pct / 100) * 90))
      },
    })

    return {
      originalFile,
      cutoutBlob,
      hasTransparentBg: true,
      warning: null,
    }
  } catch (error) {
    console.warn('[IMAGE_STUDIO_BG_FALLBACK]', error)
    onWarning?.(IMAGE_STUDIO_FALLBACK_WARNING)
    onProgress?.(100)

    return {
      originalFile,
      cutoutBlob: null,
      hasTransparentBg: false,
      warning: IMAGE_STUDIO_FALLBACK_WARNING,
    }
  }
}
