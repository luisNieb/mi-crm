import {
  compressImageBlob,
  type ImageCompressionOptions,
} from '@/src/lib/image-compression'

export interface UploadedProductImages {
  originalImage: string
  processedImage: string
  publicId: string
}

export interface UploadedSecondaryProductImage {
  secondaryImageUrl: string
  publicId: string
}

export interface UploadedCatalogCover {
  coverUrl: string
  publicId: string
}

// Fotos del catálogo: WebP ligero (~80-120 KB) para cuidar almacenamiento y
// ancho de banda de Cloudinary sin perder nitidez en tarjetas y detalle.
const PRODUCT_IMAGE_COMPRESSION: ImageCompressionOptions = {
  maxWidth: 900,
  maxHeight: 900,
  quality: 0.78,
  mimeType: 'image/webp',
}

interface CloudinarySignatureResponse {
  signature: string
  timestamp: number
  folder: string
  cloudName: string
  apiKey: string
}

interface CloudinaryUploadResponse {
  public_id: string
  secure_url: string
  cloudName: string
}

function getBlobExtension(blob: Blob): string {
  if (blob.type === 'image/webp') return 'webp'
  if (blob.type === 'image/png') return 'png'
  return 'jpg'
}

async function requestCloudinarySignature(
  scope?: string
): Promise<CloudinarySignatureResponse> {
  const signRes = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers: scope ? { 'Content-Type': 'application/json' } : undefined,
    body: scope ? JSON.stringify({ scope }) : undefined,
  })

  if (!signRes.ok) {
    throw new Error('No se pudo autorizar la subida de imagen')
  }

  return signRes.json()
}

async function uploadBlobToCloudinary(
  blob: Blob,
  filename: string,
  scope?: string
): Promise<CloudinaryUploadResponse> {
  const { signature, timestamp, folder, cloudName, apiKey } =
    await requestCloudinarySignature(scope)

  const formData = new FormData()
  formData.append('file', blob, filename)
  formData.append('api_key', apiKey)
  formData.append('timestamp', String(timestamp))
  formData.append('signature', signature)
  formData.append('folder', folder)

  const uploadRes = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: 'POST',
      body: formData,
    }
  )

  if (!uploadRes.ok) {
    const errBody = await uploadRes.text()
    throw new Error(`Error al subir imagen a Cloudinary: ${errBody}`)
  }

  const uploaded = (await uploadRes.json()) as Omit<
    CloudinaryUploadResponse,
    'cloudName'
  >

  return { ...uploaded, cloudName }
}

/**
 * Genera la URL transformada on-the-fly en Cloudinary con remoción de fondo
 * y fondo claro uniforme ideal para catálogos de ropa, calzado y joyería.
 */
export function buildCatalogImageUrls(cloudName: string, publicId: string) {
  const baseUrl = `https://res.cloudinary.com/${cloudName}/image/upload`

  const originalImage = `${baseUrl}/f_auto,q_auto,w_1000/${publicId}`

  // e_background_removal remueve el fondo del local/maniquí; b_rgb:f8fafc pone un fondo estudio neutro
  const processedImage = `${baseUrl}/e_background_removal/b_rgb:f8fafc,c_pad,w_1000,h_1250,f_auto,q_auto/${publicId}`

  return { originalImage, processedImage }
}

/**
 * URL optimizada para la segunda foto (ángulo adicional o detalle). Conserva
 * el contexto natural de la toma, sin remoción de fondo.
 */
export function buildSecondaryProductImageUrl(
  cloudName: string,
  publicId: string
) {
  const baseUrl = `https://res.cloudinary.com/${cloudName}/image/upload`
  return `${baseUrl}/f_auto,q_auto,w_900/${publicId}`
}

const BACKGROUND_REMOVAL_PROBE_TIMEOUT_MS = 5000

/**
 * Sondea la transformación de remoción de fondo antes de usarla.
 *
 * Cloudinary responde con 402/423/429 (o puede colgarse) cuando la cuota de
 * add-ons de IA se agota o queda bloqueada. En cualquier error o timeout
 * devolvemos `false` para que el llamador use la imagen original optimizada.
 */
async function isBackgroundRemovalAvailable(url: string): Promise<boolean> {
  const controller = new AbortController()
  const timeoutId = setTimeout(
    () => controller.abort(),
    BACKGROUND_REMOVAL_PROBE_TIMEOUT_MS
  )

  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })

    // No necesitamos descargar el cuerpo completo para conocer el estado.
    try {
      await response.body?.cancel()
    } catch {
      // El cancel es best-effort.
    }

    if (response.ok) return true

    console.warn('[CLOUDINARY_BG_REMOVAL_FALLBACK]', {
      status: response.status,
      cloudinaryError: response.headers.get('x-cld-error'),
      url,
    })
    return false
  } catch (error) {
    console.warn('[CLOUDINARY_BG_REMOVAL_FALLBACK]', {
      reason:
        error instanceof Error
          ? error.name === 'AbortError'
            ? 'timeout'
            : error.message
          : 'unknown',
      url,
    })
    return false
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Flujo completo cliente: Comprime -> Pide firma -> Sube a Cloudinary -> Devuelve URLs
 */
export async function uploadProductPhoto(
  file: File,
  options: { removeBackground?: boolean } = { removeBackground: true }
): Promise<UploadedProductImages> {
  // 1. Comprimir en el dispositivo del usuario
  const compressedBlob = await compressImageBlob(
    file,
    PRODUCT_IMAGE_COMPRESSION
  )

  // 2. Firmar y subir directamente a Cloudinary
  const uploaded = await uploadBlobToCloudinary(
    compressedBlob,
    `producto.${getBlobExtension(compressedBlob)}`
  )

  const { originalImage, processedImage } = buildCatalogImageUrls(
    uploaded.cloudName,
    uploaded.public_id
  )

  // 3. Si se pidió quitar fondo, verificamos la transformación con un fallback
  //    seguro: si la cuota de IA falla, usamos la foto original optimizada.
  let safeProcessedImage = originalImage
  if (options.removeBackground) {
    const backgroundRemovalAvailable =
      await isBackgroundRemovalAvailable(processedImage)
    safeProcessedImage = backgroundRemovalAvailable
      ? processedImage
      : originalImage
  }

  return {
    originalImage,
    processedImage: safeProcessedImage,
    publicId: uploaded.public_id,
  }
}

/**
 * Sube la segunda foto opcional del producto (detalle o ángulo adicional) con
 * la misma compresión WebP (900 px, 0.78) que la foto principal.
 */
export async function uploadProductSecondaryPhoto(
  file: File
): Promise<UploadedSecondaryProductImage> {
  const compressedBlob = await compressImageBlob(
    file,
    PRODUCT_IMAGE_COMPRESSION
  )

  const uploaded = await uploadBlobToCloudinary(
    compressedBlob,
    `producto-detalle.${getBlobExtension(compressedBlob)}`
  )

  return {
    secondaryImageUrl: buildSecondaryProductImageUrl(
      uploaded.cloudName,
      uploaded.public_id
    ),
    publicId: uploaded.public_id,
  }
}

/**
 * Sube la portada panorámica del catálogo con compresión WebP (1400 px, 0.8).
 * Devuelve la URL optimizada y el public_id usado por Cloudinary.
 */
export async function uploadCatalogCover(
  file: File
): Promise<UploadedCatalogCover> {
  const compressedBlob = await compressImageBlob(file, {
    maxWidth: 1400,
    maxHeight: 1400,
    quality: 0.8,
    mimeType: 'image/webp',
  })

  const uploaded = await uploadBlobToCloudinary(
    compressedBlob,
    `portada.${getBlobExtension(compressedBlob)}`,
    'store-cover'
  )

  return {
    coverUrl: `https://res.cloudinary.com/${uploaded.cloudName}/image/upload/f_auto,q_auto,w_1400/${uploaded.public_id}`,
    publicId: uploaded.public_id,
  }
}
