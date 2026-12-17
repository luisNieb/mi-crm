import {
  compressImageBlob,
  type ImageCompressionOptions,
} from '@/src/lib/image-compression'

export interface UploadedProductImages {
  originalImage: string
  processedImage: string
  /** Cutout transparente sin e_dropshadow (fallback antes de la original). */
  cutoutFallbackImage: string | null
  publicId: string
  hasTransparentBg: boolean
}

export interface ProductPhotoUploadInput {
  originalFile: Blob
  cutoutBlob?: Blob | null
  hasTransparentBg?: boolean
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

// Transformaciones estándar de Cloudinary (100% gratuitas): sin add-ons de IA.
export const STANDARD_PHOTO_TRANSFORMATIONS =
  'c_limit,w_1000,e_improve,e_sharpen:40,f_auto,q_auto'

export const TRANSPARENT_CUTOUT_TRANSFORMATIONS =
  'c_limit,w_1000,e_improve,e_sharpen:50,e_dropshadow:azimuth_215;elevation_45;spread_15,f_auto,q_auto'

export const CUTOUT_WITHOUT_SHADOW_TRANSFORMATIONS =
  'c_limit,w_1000,e_improve,e_sharpen:50,f_auto,q_auto'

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
 * Construye URLs de entrega usando solo transformaciones gratuitas de
 * Cloudinary (mejora, nitidez, sombra suave, formato y calidad automáticos).
 */
export function buildCatalogImageUrls(
  cloudName: string,
  publicId: string,
  options: { cutoutPublicId?: string | null; hasTransparentBg?: boolean } = {}
) {
  const baseUrl = `https://res.cloudinary.com/${cloudName}/image/upload`

  const originalImage = `${baseUrl}/${STANDARD_PHOTO_TRANSFORMATIONS}/${publicId}`
  const hasCutout = Boolean(
    options.hasTransparentBg && options.cutoutPublicId
  )
  const cutoutFallbackImage = hasCutout
    ? `${baseUrl}/${CUTOUT_WITHOUT_SHADOW_TRANSFORMATIONS}/${options.cutoutPublicId}`
    : null
  const processedImage = hasCutout
    ? `${baseUrl}/${TRANSPARENT_CUTOUT_TRANSFORMATIONS}/${options.cutoutPublicId}`
    : originalImage

  return { originalImage, processedImage, cutoutFallbackImage }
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
 * Flujo completo cliente: Recibe la imagen ya preparada en el dispositivo
 * (original WebP pre-redimensionado + recorte transparente opcional), sube los
 * blobs a Cloudinary y devuelve las URLs optimizadas.
 *
 * Se conserva compatibilidad con `File` directo para logos/banners: en ese
 * caso solo se comprime y se aplica la transformación estándar gratuita.
 */
export async function uploadProductPhoto(
  input: ProductPhotoUploadInput | File,
  options: { removeBackground?: boolean } = {}
): Promise<UploadedProductImages> {
  if (!(input instanceof File) && 'originalFile' in input) {
    const hasCutout = Boolean(input.hasTransparentBg && input.cutoutBlob)
    const originalBlob = input.originalFile
    const cutoutBlob = hasCutout ? input.cutoutBlob : null

    const [uploadedOriginal, uploadedCutout] = await Promise.all([
      uploadBlobToCloudinary(
        originalBlob,
        `producto.${getBlobExtension(originalBlob)}`
      ),
      cutoutBlob
        ? uploadBlobToCloudinary(
            cutoutBlob,
            `producto-recorte.${getBlobExtension(cutoutBlob)}`
          )
        : Promise.resolve(null),
    ])

    const { originalImage, processedImage, cutoutFallbackImage } =
      buildCatalogImageUrls(
        uploadedOriginal.cloudName,
        uploadedOriginal.public_id,
        {
          cutoutPublicId: uploadedCutout?.public_id,
          hasTransparentBg: hasCutout,
        }
      )

    return {
      originalImage,
      processedImage,
      cutoutFallbackImage,
      publicId: uploadedCutout?.public_id ?? uploadedOriginal.public_id,
      hasTransparentBg: hasCutout,
    }
  }

  if (options.removeBackground) {
    const { prepareImageForUpload } = await import('@/src/lib/image-studio')
    const prepared = await prepareImageForUpload(input as File, {
      removeBg: true,
    })
    return uploadProductPhoto(prepared)
  }

  const compressedBlob = await compressImageBlob(input as File, {
    maxWidth: 1000,
    maxHeight: 1000,
    quality: 0.9,
    mimeType: 'image/webp',
  })

  const uploaded = await uploadBlobToCloudinary(
    compressedBlob,
    `producto.${getBlobExtension(compressedBlob)}`
  )

  const { originalImage, processedImage, cutoutFallbackImage } =
    buildCatalogImageUrls(uploaded.cloudName, uploaded.public_id)

  return {
    originalImage,
    processedImage,
    cutoutFallbackImage,
    publicId: uploaded.public_id,
    hasTransparentBg: false,
  }
}

/**
 * Sube únicamente la versión final elegida de la foto principal (el recorte
 * con fondo transparente o la foto original) al guardar el producto. Así no
 * quedan en Cloudinary copias descartadas cuando el usuario alterna entre
 * "Con fondo recortado" y "Usar foto original".
 */
export async function uploadSelectedProductPhoto(input: {
  blob: Blob
  hasTransparentBg?: boolean
}): Promise<UploadedProductImages> {
  const hasTransparentBg = Boolean(input.hasTransparentBg)
  const uploaded = await uploadBlobToCloudinary(
    input.blob,
    `producto-${hasTransparentBg ? 'recorte' : 'original'}.${getBlobExtension(input.blob)}`
  )

  const { originalImage, processedImage, cutoutFallbackImage } =
    buildCatalogImageUrls(uploaded.cloudName, uploaded.public_id, {
      cutoutPublicId: hasTransparentBg ? uploaded.public_id : null,
      hasTransparentBg,
    })

  return {
    originalImage,
    processedImage,
    cutoutFallbackImage,
    publicId: uploaded.public_id,
    hasTransparentBg,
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
