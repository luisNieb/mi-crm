'use client'

import { useCallback, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ParsedProduct } from '../types/catalog'
import type { BusinessType } from '../generated/prisma'
import { uploadProductPhoto } from '../lib/cloudinary-upload'
import { getBusinessPreset } from '../config/business-presets'
import {
  allowsEmptyVariants,
  createDefaultVariant,
  missingVariantMessage,
} from '../lib/product-variants'
import { createProductAction } from '../app/actions/product.actions'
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



export type CreationStep = 'CAPTURE' | 'ANALYZING' | 'REVIEW'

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

  const [uploadedUrls, setUploadedUrls] = useState<{
    originalImage: string
    processedImage: string
  } | null>(null)

  const [draft, setDraft] = useState<ParsedProduct | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, startSaveTransition] = useTransition()

  const resetCreation = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setImageFile(null)
    setTextNote('')
    setUploadedUrls(null)
    setDraft(null)
    setError(null)
    setStep('CAPTURE')
  }, [])

  const handleSelectImage = (file: File) => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return URL.createObjectURL(file)
    })
    setImageFile(file)
    setError(null)
  }

  // Paso 1 -> Paso 2: Subir foto a Cloudinary y procesar con Gemini 2.5 Flash
  const analyzeWithAI = async (audioBlob: Blob | null) => {
    if (!imageFile) {
      setError('Primero toma o selecciona una foto del producto.')
      return
    }

    setError(null)
    setStep('ANALYZING')

    try {
      const images = await uploadProductPhoto(imageFile, {
        removeBackground: removeBg,
      })
      setUploadedUrls({
        originalImage: images.originalImage,
        processedImage: images.processedImage,
      })

      const formData = new FormData()
      formData.append('imageUrl', images.processedImage)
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
      setError(
        safeDisplayError(err, 'Ocurrió un error al procesar el producto.')
      )
      setStep('CAPTURE')
    }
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

    startSaveTransition(async () => {
      try {
        const result = await createProductAction({
          ...candidate,
          variants,
          originalImage: uploadedUrls.originalImage,
          processedImage: uploadedUrls.processedImage,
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
    draft,
    setDraft,
    error,
    isSaving,
    handleSelectImage,
    analyzeWithAI,
    publishProduct,
    resetCreation,
  }
}