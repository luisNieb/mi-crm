export interface ImageCompressionOptions {
  maxWidth?: number
  maxHeight?: number
  quality?: number
  mimeType?: string
  /** Color de fondo para rellenar transparencias antes de exportar (ej. JPEG). */
  background?: string
}

export interface CompressedMenuImage {
  base64: string
  mimeType: 'image/jpeg' | 'image/webp'
  /** Data URL lista para usarse como vista previa local sin subir a la nube. */
  dataUrl: string
  sizeBytes: number
}

// Las fotos de menú necesitan más resolución que una foto de producto para que
// la IA distinga nombres y precios, pero se mantienen ligeras en el payload.
export const MENU_IMAGE_COMPRESSION: ImageCompressionOptions = {
  maxWidth: 1600,
  maxHeight: 1600,
  quality: 0.82,
  mimeType: 'image/jpeg',
  background: '#ffffff',
}

/**
 * Comprime y redimensiona una imagen en el dispositivo del usuario antes de
 * subirla o enviarla a un servicio de IA.
 */
export async function compressImageBlob(
  file: Blob,
  {
    maxWidth = 1400,
    maxHeight = 1400,
    quality = 0.8,
    mimeType = 'image/jpeg',
    background,
  }: ImageCompressionOptions = {}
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

      if (background) {
        ctx.fillStyle = background
        ctx.fillRect(0, 0, width, height)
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

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const commaIndex = result.indexOf(',')
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result)
    }
    reader.onerror = () => reject(new Error('No se pudo procesar la imagen'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Prepara una foto de menú (máx. 1600 px, JPEG 0.82) para enviarla inline a
 * Gemini. No se sube a Cloudinary ni se persiste en el servidor.
 */
export async function compressMenuImageForAI(
  file: File
): Promise<CompressedMenuImage> {
  const compressedBlob = await compressImageBlob(file, MENU_IMAGE_COMPRESSION)
  const base64 = await blobToBase64(compressedBlob)
  const mimeType: 'image/jpeg' | 'image/webp' =
    compressedBlob.type === 'image/webp' ? 'image/webp' : 'image/jpeg'

  return {
    base64,
    mimeType,
    dataUrl: `data:${mimeType};base64,${base64}`,
    sizeBytes: compressedBlob.size,
  }
}
