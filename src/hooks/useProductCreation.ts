'use client'

import { useCallback, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ParsedProduct } from '../types/catalog'
import type { BusinessType } from '../generated/prisma'
import {
  uploadProductPhoto,
  uploadProductSecondaryPhoto,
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

// Cualquier mensaje técnico o JSON crudo que llegue a la UI se traduce aquí.
function safeDisplayError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message.trim() : ''
  if (!raw) return fallback

  const looksRaw =
    raw.startsWith('{') ||
    raw.startsWith('[') ||
    /fetch failed|failed to fetch|load failed|network|ECONNRESET|ETIMEDOUT|timeout|AbortError/i.test(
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

export type CreationStep = 'CAPTURE' | 'ANALYZING' | 'REVIEW'

interface UploadedMainImages {
  originalImage: string
  processedImage: string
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
  const [removeBg, setRemoveBg] = useState(false)

  const [uploadedUrls, setUploadedUrls] = useState<UploadedMainImages | null>(
    null
  )
  const uploadedUrlsRef = useRef<UploadedMainImages | null>(null)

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

  const setMainUploadedUrls = useCallback((value: UploadedMainImages | null) => {
    uploadedUrlsRef.current = value
    setUploadedUrls(value)
  }, [])

  const discardUploadedMain = useCallback(() => {
    const current = uploadedUrlsRef.current
    if (!current) return
    uploadedUrlsRef.current = null
    setUploadedUrls(null)
    discardTempImage(current.processedImage)
  }, [discardTempImage])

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
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setImageFile(null)
    setTextNote('')
    uploadedUrlsRef.current = null
    setUploadedUrls(null)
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
  }, [revokeSecondaryPreview])

  const handleSelectImage = (file: File) => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return URL.createObjectURL(file)
    })
    setImageFile(file)
    setError(null)
    // Si existía una subida previa aún no publicada, la liberamos.
    discardUploadedMain()
  }

  // Paso 1 -> Paso 2: Subir foto a Cloudinary y procesar con Gemini 2.5 Flash
  const analyzeWithAI = async (audioBlob: Blob | null) => {
    if (!imageFile) {
      setError('Primero toma o selecciona una foto del producto.')
      return
    }

    setError(null)
    setStep('ANALYZING')
    discardUploadedMain()

    let uploadedMain: UploadedMainImages | null = null

    try {
      const images = await uploadProductPhoto(imageFile, {
        removeBackground: removeBg,
      })
      uploadedMain = {
        originalImage: images.originalImage,
        processedImage: images.processedImage,
      }
      setMainUploadedUrls(uploadedMain)

      const formData = new FormData()
      formData.append('imageUrl', images.processedImage)
      formData.append('originalImage', images.originalImage)
      if (textNote.trim()) {
        formData.append('notes', textNote.trim())
      }
      if (audioBlob) {
        formData.append('audio', audioBlob, 'nota-voz.webm')
      }

      const res = await fetch('/api/ai/parse-product', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()
      if (!res.ok) {
        const rawError =
          typeof data?.error === 'string' ? data.error.trim() : ''
        const shouldFormat =
          !rawError ||
          res.status >= 500 ||
          rawError.startsWith('{') ||
          rawError.startsWith('[')

        throw new Error(
          shouldFormat ? formatAiErrorMessage(rawError) : rawError
        )
      }

      setDraft(data.product)
      setStep('REVIEW')
    } catch (err) {
      if (uploadedMain) {
        uploadedUrlsRef.current = null
        setUploadedUrls(null)
        discardTempImage(uploadedMain.processedImage)
      }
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
    discardUploadedMain()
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
    if (!candidate || !uploadedUrls) return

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

    const mainImages = uploadedUrls

    startSaveTransition(async () => {
      try {
        const result = await createProductAction({
          ...candidate,
          variants,
          originalImage: mainImages.originalImage,
          processedImage: mainImages.processedImage,
          secondaryImageUrl: secondaryImageUrl ?? null,
          trackStock: productTrackStock,
        })

        if (!result.success) {
          throw new Error(result.error)
        }

        // Limpiar todos los datos del producto recién creado
        resetCreation()
        onSuccessReset?.()

        // Invalidamos el Router Cache del cliente antes de navegar para que
        // /inventario no reutilice el payload cacheado de una visita anterior
        // y pinte el producto recién creado sin necesidad de F5.
        router.refresh()
        router.push('/inventario')
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo guardar el producto.'
        )
      }
    })
  }

  return {
    step,
    setStep,
    imageFile,
    previewUrl,
    textNote,
    setTextNote,
    removeBg,
    setRemoveBg,
    uploadedUrls,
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
