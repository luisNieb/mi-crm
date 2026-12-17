'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ParsedProduct } from '../types/catalog'
import type { BusinessType } from '../generated/prisma'
import {
  uploadProductSecondaryPhoto,
  uploadSelectedProductPhoto,
} from '../lib/cloudinary-upload'
import { getBusinessPreset } from '../config/business-presets'
import {
  allowsEmptyVariants,
  createDefaultVariant,
  missingVariantMessage,
} from '../lib/product-variants'
import {
  createProductAction,
  discardUnsavedProductImageAction,
} from '../app/actions/product.actions'
import { formatAiErrorMessage } from '../lib/ai-errors'
import {
  IMAGE_STUDIO_BG_TIMEOUT_MS,
  IMAGE_STUDIO_FALLBACK_WARNING,
  removeBackgroundFromImage,
  resizeImageForStudio,
} from '../lib/image-studio'

// Cualquier mensaje técnico o JSON crudo que llegue a la UI se traduce aquí.
function safeDisplayError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message.trim() : ''
  if (!raw) return fallback

  const looksRaw =
    raw.startsWith('{') ||
    raw.startsWith('[') ||
    /cloudinary|fetch failed|failed to fetch|load failed|network|ECONNRESET|ETIMEDOUT|timeout|AbortError|status \d{3}/i.test(
      raw
    )

  return looksRaw ? formatAiErrorMessage(err) : raw
}

function friendlyUploadError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message.trim() : ''
  if (!raw) return fallback

  const looksTechnical =
    raw.startsWith('{') ||
    raw.startsWith('[') ||
    /cloudinary|fetch failed|failed to fetch|load failed|network|ECONNRESET|ETIMEDOUT|timeout|AbortError|status \d{3}/i.test(
      raw
    )

  return looksTechnical ? fallback : raw
}

async function requestProductParse(
  imageBlob: Blob,
  notes: string,
  audioBlob: Blob | null
): Promise<ParsedProduct> {
  const formData = new FormData()
  const extension =
    imageBlob.type === 'image/webp'
      ? 'webp'
      : imageBlob.type === 'image/png'
        ? 'png'
        : 'jpg'
  formData.append('image', imageBlob, `producto.${extension}`)
  if (notes.trim()) formData.append('notes', notes.trim())
  if (audioBlob) formData.append('audio', audioBlob, 'nota-voz.webm')

  const res = await fetch('/api/ai/parse-product', {
    method: 'POST',
    body: formData,
  })

  const data = await res.json()
  if (!res.ok) {
    const rawError = typeof data?.error === 'string' ? data.error.trim() : ''
    const shouldFormat =
      !rawError || res.status >= 500 || rawError.startsWith('{') || rawError.startsWith('[')

    throw new Error(shouldFormat ? formatAiErrorMessage(rawError) : rawError)
  }

  return data.product as ParsedProduct
}

export type CreationStep = 'CAPTURE' | 'ANALYZING' | 'REVIEW'

/**
 * Versiones preparadas localmente de la foto principal. Ambas viven solo en
 * memoria (con object URLs para la vista previa) hasta que el usuario publica:
 * en ese momento se sube únicamente la versión seleccionada a Cloudinary.
 */
interface PreparedMainImage {
  originalBlob: Blob
  cutoutBlob: Blob | null
  hasTransparentBg: boolean
  originalPreviewUrl: string
  cutoutPreviewUrl: string | null
}

function revokeObjectUrl(url: string | null | undefined) {
  if (url) URL.revokeObjectURL(url)
}

export function useProductCreation(
  businessType?: BusinessType | null,
  trackStock = false
) {
  const router = useRouter()
  const [step, setStep] = useState<CreationStep>('CAPTURE')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [textNote, setTextNote] = useState('')
  const [removeBg, setRemoveBg] = useState(true)
  const [bgProgress, setBgProgress] = useState(0)
  const [isRemovingBg, setIsRemovingBg] = useState(false)
  const [bgWarning, setBgWarning] = useState<string | null>(null)
  const [preferOriginalImage, setPreferOriginalImage] = useState(false)
  const analyzeRunRef = useRef(0)

  // Foto principal preparada localmente (sin subir aún a Cloudinary).
  const [preparedMainImage, setPreparedMainImage] =
    useState<PreparedMainImage | null>(null)
  const preparedMainImageRef = useRef<PreparedMainImage | null>(null)

  const [secondaryPreviewUrl, setSecondaryPreviewUrl] = useState<
    string | null
  >(null)
  const secondaryPreviewRef = useRef<string | null>(null)
  const [secondaryImageUrl, setSecondaryImageUrl] = useState<string | null>(
    null
  )
  const secondaryImageUrlRef = useRef<string | null>(null)
  const secondaryUploadIdRef = useRef(0)
  const [isUploadingSecondary, setIsUploadingSecondary] = useState(false)
  const [secondaryError, setSecondaryError] = useState<string | null>(null)

  const [draft, setDraft] = useState<ParsedProduct | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, startSaveTransition] = useTransition()

  const discardTempImage = useCallback((url: string | null | undefined) => {
    if (!url) return
    void discardUnsavedProductImageAction(url).catch(() => {
      // La limpieza es best-effort: no debe interrumpir la edición.
    })
  }, [])

  // Al desmontar liberamos las vistas previas locales que sigan vivas.
  useEffect(() => {
    return () => {
      const currentMain = preparedMainImageRef.current
      if (currentMain) {
        revokeObjectUrl(currentMain.originalPreviewUrl)
        revokeObjectUrl(currentMain.cutoutPreviewUrl)
      }
      revokeObjectUrl(secondaryPreviewRef.current)
    }
  }, [])

  const setMainPreparedImage = useCallback(
    (value: PreparedMainImage | null) => {
      preparedMainImageRef.current = value
      setPreparedMainImage(value)
    },
    []
  )

  /**
   * Libera las versiones locales de la foto principal. No hay nada que borrar
   * en Cloudinary porque todavía no se ha subido ninguna versión.
   */
  const clearPreparedMainImage = useCallback(() => {
    const current = preparedMainImageRef.current
    if (!current) return
    preparedMainImageRef.current = null
    setPreparedMainImage(null)
    revokeObjectUrl(current.originalPreviewUrl)
    revokeObjectUrl(current.cutoutPreviewUrl)
  }, [])

  const revokeSecondaryPreview = useCallback(() => {
    const preview = secondaryPreviewRef.current
    if (preview) URL.revokeObjectURL(preview)
    secondaryPreviewRef.current = null
    setSecondaryPreviewUrl(null)
  }, [])

  const discardSecondary = useCallback(() => {
    secondaryUploadIdRef.current += 1
    const uploaded = secondaryImageUrlRef.current
    secondaryImageUrlRef.current = null
    setSecondaryImageUrl(null)
    if (uploaded) discardTempImage(uploaded)
    revokeSecondaryPreview()
    setIsUploadingSecondary(false)
    setSecondaryError(null)
  }, [discardTempImage, revokeSecondaryPreview])

  const resetCreation = useCallback(() => {
    analyzeRunRef.current += 1
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setImageFile(null)
    setTextNote('')
    setBgProgress(0)
    setIsRemovingBg(false)
    setBgWarning(null)
    setPreferOriginalImage(false)
    clearPreparedMainImage()
    // Las imágenes ya quedaron persistidas: solo limpiamos estado local.
    secondaryUploadIdRef.current += 1
    secondaryImageUrlRef.current = null
    setSecondaryImageUrl(null)
    revokeSecondaryPreview()
    setIsUploadingSecondary(false)
    setSecondaryError(null)
    setDraft(null)
    setError(null)
    setStep('CAPTURE')
  }, [clearPreparedMainImage, revokeSecondaryPreview])

  const handleSelectImage = (file: File) => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return URL.createObjectURL(file)
    })
    setImageFile(file)
    setError(null)
    setBgWarning(null)
    setBgProgress(0)
    setPreferOriginalImage(false)
    // Si había una foto preparada sin publicar, liberamos sus vistas locales.
    clearPreparedMainImage()
  }

  // Paso 1 -> Paso 2: pre-redimensiona, analiza con Gemini y quita el fondo
  // localmente en paralelo. Ambas versiones se conservan solo en memoria; la
  // subida a Cloudinary ocurre al publicar y únicamente con la elegida.
  const analyzeWithAI = async (audioBlob: Blob | null) => {
    if (!imageFile) {
      setError('Primero toma o selecciona una foto del producto.')
      return
    }

    setError(null)
    setBgWarning(null)
    setPreferOriginalImage(false)
    setBgProgress(0)
    setIsRemovingBg(false)
    setStep('ANALYZING')
    clearPreparedMainImage()

    const runId = analyzeRunRef.current + 1
    analyzeRunRef.current = runId

    try {
      // 1. Pre-resize rápido en el cliente (WebP máx. 1000 px).
      const originalFile = await resizeImageForStudio(imageFile)
      if (analyzeRunRef.current !== runId) return
      setBgProgress(removeBg ? 10 : 100)

      // 2. Gemini usa la foto original limpia mientras la IA local recorta.
      const parsePromise = requestProductParse(originalFile, textNote, audioBlob)

      let bgPromise: Promise<{
        cutoutBlob: Blob | null
        warning: string | null
      }>

      if (removeBg) {
        setIsRemovingBg(true)
        bgPromise = removeBackgroundFromImage(originalFile, {
          timeoutMs: IMAGE_STUDIO_BG_TIMEOUT_MS,
          onProgress: (pct) => {
            if (analyzeRunRef.current === runId) {
              setBgProgress(Math.round(10 + (pct / 100) * 90))
            }
          },
        })
          .then((cutoutBlob) => {
            if (analyzeRunRef.current === runId) setBgProgress(100)
            return { cutoutBlob, warning: null }
          })
          .catch((err) => {
            console.warn('[IMAGE_STUDIO_BG_FALLBACK]', err)
            const message = IMAGE_STUDIO_FALLBACK_WARNING
            if (analyzeRunRef.current === runId) {
              setBgWarning(message)
              setBgProgress(100)
            }
            return { cutoutBlob: null, warning: message }
          })
          .finally(() => {
            if (analyzeRunRef.current === runId) setIsRemovingBg(false)
          })
      } else {
        bgPromise = Promise.resolve({ cutoutBlob: null, warning: null })
      }

      const [product, bgResult] = await Promise.all([
        parsePromise,
        bgPromise,
      ])
      if (analyzeRunRef.current !== runId) return

      // 3. Conservar ambas versiones solo en memoria con object URLs locales.
      // La subida a Cloudinary se difiere hasta publicar el producto.
      const originalPreviewUrl = URL.createObjectURL(originalFile)
      const cutoutPreviewUrl = bgResult.cutoutBlob
        ? URL.createObjectURL(bgResult.cutoutBlob)
        : null
      const preparedImage: PreparedMainImage = {
        originalBlob: originalFile,
        cutoutBlob: bgResult.cutoutBlob,
        hasTransparentBg: Boolean(bgResult.cutoutBlob),
        originalPreviewUrl,
        cutoutPreviewUrl,
      }
      setMainPreparedImage(preparedImage)
      setDraft(product)
      setStep('REVIEW')
    } catch (err) {
      analyzeRunRef.current += 1
      setIsRemovingBg(false)
      clearPreparedMainImage()
      setError(
        safeDisplayError(err, 'Ocurrió un error al procesar el producto.')
      )
      setStep('CAPTURE')
    }
  }

  // Subida opcional de la segunda foto (detalle / ángulo adicional)
  const handleSelectSecondaryImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setSecondaryError('Selecciona un archivo de imagen válido.')
      return
    }

    setSecondaryError(null)

    const uploadId = secondaryUploadIdRef.current + 1
    secondaryUploadIdRef.current = uploadId

    // Descartamos la subida y vista previa anteriores antes de reemplazar.
    const previousUploaded = secondaryImageUrlRef.current
    secondaryImageUrlRef.current = null
    setSecondaryImageUrl(null)
    if (previousUploaded) discardTempImage(previousUploaded)

    revokeSecondaryPreview()
    const nextPreview = URL.createObjectURL(file)
    secondaryPreviewRef.current = nextPreview
    setSecondaryPreviewUrl(nextPreview)
    setIsUploadingSecondary(true)

    try {
      const uploaded = await uploadProductSecondaryPhoto(file)

      // Si el usuario reemplazó o quitó la foto mientras subía, limpiamos.
      if (secondaryUploadIdRef.current !== uploadId) {
        discardTempImage(uploaded.secondaryImageUrl)
        return
      }

      secondaryImageUrlRef.current = uploaded.secondaryImageUrl
      setSecondaryImageUrl(uploaded.secondaryImageUrl)
    } catch (err) {
      if (secondaryUploadIdRef.current !== uploadId) return
      setSecondaryError(
        friendlyUploadError(
          err,
          'No se pudo subir la foto secundaria. Revisa tu conexión e intenta de nuevo.'
        )
      )
    } finally {
      if (secondaryUploadIdRef.current === uploadId) {
        setIsUploadingSecondary(false)
      }
    }
  }

  const handleRemoveSecondaryImage = () => {
    discardSecondary()
  }

  const handleBackToCapture = () => {
    clearPreparedMainImage()
    discardSecondary()
    setStep('CAPTURE')
  }

  // Paso 2 -> Guardar definitivo en Neon y limpiar estado en memoria
  const publishProduct = (
    draftOverride?: ParsedProduct,
    onSuccessReset?: () => void,
    productTrackStock = true
  ) => {
    // El editor envía el borrador final con la variante pendiente ya incluida.
    const candidate = draftOverride ?? draft
    const preparedMain = preparedMainImageRef.current
    if (!candidate || !preparedMain) return

    if (isUploadingSecondary) {
      setError('Espera a que termine de subirse la foto secundaria.')
      return
    }

    if (secondaryPreviewUrl && !secondaryImageUrl) {
      setError(
        'No se pudo subir la foto secundaria. Intenta de nuevo o quítala antes de publicar.'
      )
      return
    }

    setError(null)

    let variants = candidate.variants
    if (variants.length === 0) {
      // Giros sin opciones obligatorias: publicamos con una variante neutra.
      if (!allowsEmptyVariants(businessType)) {
        const preset = getBusinessPreset(businessType)
        setError(missingVariantMessage(preset.option1Label, businessType))
        return
      }
      variants = [
        createDefaultVariant({
          withStock: trackStock && productTrackStock,
        }),
      ]
    }

    variants = variants.map((variant) => ({
      ...variant,
      sizes: variant.sizes.map((sizeObj) => ({
        ...sizeObj,
        priceOverride:
          typeof sizeObj.priceOverride === 'number' &&
          Number.isFinite(sizeObj.priceOverride) &&
          sizeObj.priceOverride > 0
            ? sizeObj.priceOverride
            : null,
      })),
    }))

    // Solo se persiste la versión elegida: recorte transparente u original.
    const useCutout = Boolean(
      !preferOriginalImage &&
        preparedMain.hasTransparentBg &&
        preparedMain.cutoutBlob
    )
    const selectedBlob =
      useCutout && preparedMain.cutoutBlob
        ? preparedMain.cutoutBlob
        : preparedMain.originalBlob

    startSaveTransition(async () => {
      let uploadedMain: Awaited<
        ReturnType<typeof uploadSelectedProductPhoto>
      > | null = null

      try {
        uploadedMain = await uploadSelectedProductPhoto({
          blob: selectedBlob,
          hasTransparentBg: useCutout,
        })

        const result = await createProductAction({
          ...candidate,
          variants,
          originalImage: uploadedMain.originalImage,
          processedImage: uploadedMain.processedImage,
          secondaryImageUrl: secondaryImageUrl ?? null,
          trackStock: productTrackStock,
        })

        if (!result.success) {
          // Si la acción falla, borramos la imagen recién subida de Cloudinary
          // para no dejar un archivo huérfano.
          discardTempImage(uploadedMain.originalImage)
          uploadedMain = null
          setError(result.error)
          return
        }

        // La imagen ya quedó asociada al producto: no debe eliminarse.
        uploadedMain = null

        // Limpiar todos los datos del producto recién creado
        resetCreation()
        onSuccessReset?.()

        // Invalidamos el Router Cache del cliente antes de navegar para que
        // /inventario no reutilice el payload cacheado de una visita anterior
        // y pinte el producto recién creado sin necesidad de F5.
        router.refresh()
        router.push('/inventario')
      } catch (err) {
        if (uploadedMain) {
          discardTempImage(uploadedMain.originalImage)
        }
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo guardar el producto.'
        )
      }
    })
  }

  const hasCutoutImage = Boolean(
    preparedMainImage?.hasTransparentBg && preparedMainImage.cutoutPreviewUrl
  )
  const selectedMainImageUrl = preparedMainImage
    ? preferOriginalImage || !hasCutoutImage
      ? preparedMainImage.originalPreviewUrl
      : preparedMainImage.cutoutPreviewUrl ??
        preparedMainImage.originalPreviewUrl
    : null
  const originalMainImageUrl =
    preparedMainImage?.originalPreviewUrl ?? null

  return {
    step,
    setStep,
    imageFile,
    previewUrl,
    textNote,
    setTextNote,
    removeBg,
    setRemoveBg,
    bgProgress,
    isRemovingBg,
    bgWarning,
    preferOriginalImage,
    setPreferOriginalImage,
    hasCutoutImage,
    selectedMainImageUrl,
    originalMainImageUrl,
    secondaryPreviewUrl,
    secondaryImageUrl,
    isUploadingSecondary,
    secondaryError,
    draft,
    setDraft,
    error,
    isSaving,
    handleSelectImage,
    handleSelectSecondaryImage,
    handleRemoveSecondaryImage,
    handleBackToCapture,
    analyzeWithAI,
    publishProduct,
    resetCreation,
  }
}
