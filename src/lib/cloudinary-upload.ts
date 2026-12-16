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

interface CompressionOptions {
  maxWidth?: number
  maxHeight?: number
  quality?: number
  mimeType?: string
}

// Fotos del catálogo: WebP ligero (~80-120 KB) para cuidar almacenamiento y
// ancho de banda de Cloudinary sin perder nitidez en tarjetas y detalle.
const PRODUCT_IMAGE_COMPRESSION: CompressionOptions = {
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

/**
 * Comprime una imagen en el dispositivo antes de subirla.
 * Permite reutilizar el pipeline para productos (JPEG) y portadas (WebP).
 */
async function compressImageForUpload(
  file: File,
  {
    maxWidth = 1400,
    maxHeight = 1400,
    quality = 0.8,
    mimeType = 'image/jpeg',
  }: CompressionOptions = {}
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(objectUrl)

      let { width, height } = img
      if (width > maxWidth || height > maxHeight) {
        const scale = Math.min(maxWidth / width, maxHeight / height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('No se pudo inicializar el lienzo de compresión'))
        return
      }

      ctx.drawImage(img, 0, 0, width, height)

      const resolveBlob = (blob: Blob | null) => {
        if (blob) {
          resolve(blob)
          return
        }

        // Algunos navegadores no soportan exportar WebP desde canvas.
        if (mimeType !== 'image/jpeg') {
          canvas.toBlob(
            (jpegBlob) => {
              if (jpegBlob) resolve(jpegBlob)
              else reject(new Error('Error al comprimir la imagen'))
            },
            'image/jpeg',
            quality
          )
          return
        }

        reject(new Error('Error al comprimir la imagen'))
      }

      canvas.toBlob(resolveBlob, mimeType, quality)
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Archivo de imagen inválido'))
    }

    img.src = objectUrl
  })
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

/**
 * Flujo completo cliente: Comprime -> Pide firma -> Sube a Cloudinary -> Devuelve URLs
 */
export async function uploadProductPhoto(
  file: File,
  options: { removeBackground?: boolean } = { removeBackground: true }
): Promise<UploadedProductImages> {
  // 1. Comprimir en el dispositivo del usuario
  const compressedBlob = await compressImageForUpload(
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

  return {
    originalImage,
    processedImage: options.removeBackground ? processedImage : originalImage,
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
  const compressedBlob = await compressImageForUpload(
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
  const compressedBlob = await compressImageForUpload(file, {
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
