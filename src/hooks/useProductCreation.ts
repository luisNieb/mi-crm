'use client'

import { useCallback, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ParsedProduct } from '../types/catalog'
import { uploadProductPhoto } from '../lib/cloudinary-upload'
import { createProductAction } from '../app/actions/product.actions'



export type CreationStep = 'CAPTURE' | 'ANALYZING' | 'REVIEW'

export function useProductCreation() {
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
        throw new Error(data.error || 'No se pudo analizar el producto con IA')
      }

      setDraft(data.product)
      setStep('REVIEW')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al procesar el producto.'
      )
      setStep('CAPTURE')
    }
  }

  // Paso 2 -> Guardar definitivo en Neon y limpiar estado en memoria
  const publishProduct = (onSuccessReset?: () => void) => {
    if (!draft || !uploadedUrls) return
    setError(null)

    startSaveTransition(async () => {
      try {
        await createProductAction({
          ...draft,
          originalImage: uploadedUrls.originalImage,
          processedImage: uploadedUrls.processedImage,
        })

        // Limpiar todos los datos del producto recién creado
        resetCreation()
        onSuccessReset?.()

        router.push('/inventario')
        router.refresh()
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