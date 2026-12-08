export interface UploadedProductImages {
  originalImage: string
  processedImage: string
  publicId: string
}

/**
 * Comprime la foto tomada desde la cámara del celular antes de subirla
 * para que la subida en 4G tome menos de 2 segundos.
 */
async function compressImageForMobile(file: File, maxDimension = 1400): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(objectUrl)

      let { width, height } = img
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width)
          width = maxDimension
        } else {
          width = Math.round((width * maxDimension) / height)
          height = maxDimension
        }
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
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob)
          else reject(new Error('Error al comprimir la imagen'))
        },
        'image/jpeg',
        0.85
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Archivo de imagen inválido'))
    }

    img.src = objectUrl
  })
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
 * Flujo completo cliente: Comprime -> Pide firma -> Sube a Cloudinary -> Devuelve URLs
 */
export async function uploadProductPhoto(
  file: File,
  options: { removeBackground?: boolean } = { removeBackground: true }
): Promise<UploadedProductImages> {
  // 1. Comprimir en el dispositivo del usuario
  const compressedBlob = await compressImageForMobile(file)

  // 2. Obtener firma segura desde Next.js
  const signRes = await fetch('/api/cloudinary/sign', { method: 'POST' })
  if (!signRes.ok) {
    throw new Error('No se pudo autorizar la subida de imagen')
  }

  const { signature, timestamp, folder, cloudName, apiKey } = await signRes.json()

  // 3. Subir directamente a la API de Cloudinary
  const formData = new FormData()
  formData.append('file', compressedBlob, 'producto.jpg')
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

  const uploaded = await uploadRes.json()
  const { originalImage, processedImage } = buildCatalogImageUrls(
    cloudName,
    uploaded.public_id
  )

  return {
    originalImage,
    processedImage: options.removeBackground ? processedImage : originalImage,
    publicId: uploaded.public_id,
  }
}