import { v2 as cloudinary } from 'cloudinary'

cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})

// Prefijos de transformación que Cloudinary usa en las URLs
// (f_auto, q_auto, w_1000, e_background_removal, c_pad, b_rgb, etc.).
const TRANSFORMATION_KEYS = new Set([
  'a', 'ac', 'af', 'ar', 'b', 'bo', 'c', 'co', 'cs', 'd', 'df', 'dl', 'dn',
  'dpr', 'du', 'e', 'eo', 'f', 'fl', 'fn', 'fps', 'g', 'h', 'if', 'ki', 'l',
  'o', 'p', 'pg', 'q', 'r', 's', 'sd', 'sm', 'so', 'sp', 't', 'u', 'vc', 'vs',
  'w', 'x', 'y', 'z',
])

function isTransformationOrVersionSegment(segment: string): boolean {
  // Versión: v1234567
  if (/^v\d+$/.test(segment)) return true

  // Transformaciones compuestas: "f_auto,q_auto" o "b_rgb:f8fafc,c_pad"
  if (segment.includes(',') || segment.includes(':')) return true

  // Transformación simple: "w_1000", "e_background_removal", "c_pad"
  const match = /^([a-z]{1,3})_/i.exec(segment)
  return Boolean(match && TRANSFORMATION_KEYS.has(match[1].toLowerCase()))
}

/**
 * Devuelve una URL limpia y optimizada de Cloudinary SIN transformaciones de
 * IA (como `e_background_removal`), útil para Gemini o como fallback cuando la
 * cuota de remoción de fondo está agotada o bloqueada.
 *
 * Si la URL no es de Cloudinary o no se puede interpretar, la devuelve tal cual.
 */
export function buildCleanCloudinaryImageUrl(
  imageUrl: string | null | undefined,
  width = 1200
): string {
  if (!imageUrl) return ''
  const publicId = extractCloudinaryPublicId(imageUrl)
  if (!publicId) return imageUrl

  try {
    const parsed = new URL(imageUrl)
    const cloudName = parsed.pathname.split('/').filter(Boolean)[0]
    if (!cloudName || parsed.hostname !== 'res.cloudinary.com') return imageUrl
    return `https://res.cloudinary.com/${cloudName}/image/upload/f_auto,q_auto,w_${width}/${publicId}`
  } catch {
    return imageUrl
  }
}

/**
 * Extrae el `public_id` de una URL estándar de Cloudinary.
 *
 * Ejemplos soportados:
 * - https://res.cloudinary.com/demo/image/upload/v123456/carpeta/foto.jpg -> carpeta/foto
 * - https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1000/carpeta/foto.jpg -> carpeta/foto
 * - https://res.cloudinary.com/demo/image/upload/e_background_removal/b_rgb:f8fafc,c_pad,w_1000/carpeta/foto.jpg -> carpeta/foto
 *
 * Devuelve `null` cuando la URL no es de Cloudinary o no se puede interpretar.
 */
export function extractCloudinaryPublicId(
  imageUrl: string | null | undefined
): string | null {
  if (!imageUrl) return null

  try {
    const url = new URL(imageUrl)
    if (url.hostname !== 'res.cloudinary.com') return null

    const configuredCloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
    if (configuredCloudName) {
      const cloudSegment = url.pathname.split('/').filter(Boolean)[0]
      if (cloudSegment !== configuredCloudName) return null
    }

    const marker = '/image/upload/'
    const markerIndex = url.pathname.indexOf(marker)
    if (markerIndex === -1) return null

    const segments = url.pathname
      .slice(markerIndex + marker.length)
      .split('/')
      .filter(Boolean)

    if (segments.length === 0) return null

    // Recorremos de atrás hacia adelante: el public_id (carpetas + archivo) está
    // al final de la URL. Nos detenemos en la primera transformación o versión.
    const publicIdSegments: string[] = []
    for (let index = segments.length - 1; index >= 0; index -= 1) {
      const segment = segments[index]
      if (
        publicIdSegments.length > 0 &&
        isTransformationOrVersionSegment(segment)
      ) {
        break
      }
      publicIdSegments.unshift(segment)
    }

    if (publicIdSegments.length === 0) return null

    // Cloudinary guarda el public_id sin la extensión del formato (.jpg, .png).
    const lastIndex = publicIdSegments.length - 1
    publicIdSegments[lastIndex] = publicIdSegments[lastIndex].replace(
      /\.[a-z0-9]+$/i,
      ''
    )

    const publicId = publicIdSegments
      .map((segment) => decodeURIComponent(segment))
      .join('/')

    return publicId || null
  } catch {
    return null
  }
}

/**
 * Elimina una imagen de Cloudinary a partir de su URL pública.
 *
 * Es una operación "best effort": si la URL es externa, ya no existe o
 * Cloudinary falla, se ignora el error para no romper la actualización del
 * producto.
 */
export async function deleteCloudinaryImageByUrl(
  imageUrl: string | null | undefined
): Promise<void> {
  const publicId = extractCloudinaryPublicId(imageUrl)
  if (!publicId) return

  try {
    await cloudinary.uploader.destroy(publicId)
  } catch (error) {
    // La limpieza es best-effort: la imagen anterior pudo ser externa, haber
    // sido eliminada ya, o el servicio no estar disponible. Registramos el
    // error sin romper la mutación que originó la limpieza.
    console.error('No se pudo eliminar la imagen de Cloudinary:', error)
  }
}
