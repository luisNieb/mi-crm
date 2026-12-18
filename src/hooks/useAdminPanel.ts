'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { uploadProductPhoto } from '../lib/cloudinary-upload'
import {
  addStoreAssistantMessagesAction,
  createBannerTemplateAction,
  deleteBannerTemplateAction,
  toggleBannerStatusAction,
  toggleStorePlanAction,
  toggleStoreStatusAction,
  updateStoreAssistantLimitAction,
} from '../app/actions/admin.actions'
import type { AssistantMessageAddonPack } from '@/src/modules/catalog-ai/catalog-ai.addon-packs'
import { StorePlan, SubscriptionStatus } from '../generated/prisma'




export function useAdminPanel() {
  const router = useRouter()
  const [bannerName, setBannerName] = useState('')
  const [categoryHint, setCategoryHint] = useState('Ropa y Moda')
  const [bannerFile, setBannerFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleSelectBannerFile = (file: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setBannerFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setError(null)
  }

  const handleUploadNewBanner = async () => {
    if (!bannerFile || !bannerName.trim()) {
      setError('Selecciona una imagen y escribe un nombre para el banner.')
      return
    }

    setError(null)
    setSuccessMsg(null)
    setIsUploading(true)

    try {
      // Subir imagen de portada sin remoción de fondo
      const uploaded = await uploadProductPhoto(bannerFile, {
        removeBackground: false,
      })

      const res = await createBannerTemplateAction({
        name: bannerName.trim(),
        categoryHint: categoryHint.trim() || 'General',
        imageUrl: uploaded.originalImage,
      })

      if (res.error) {
        setError(res.error)
        return
      }

      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setBannerName('')
      setBannerFile(null)
      setPreviewUrl(null)
      setSuccessMsg('✓ Banner publicado y disponible para todas las tiendas.')
      router.refresh()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error al subir el banner a Cloudinary.'
      )
    } finally {
      setIsUploading(false)
    }
  }

  const handleToggleBanner = (bannerId: string, nextActive: boolean) => {
    startTransition(async () => {
      const res = await toggleBannerStatusAction(bannerId, nextActive)
      if (res.error) setError(res.error)
      else router.refresh()
    })
  }

  const handleDeleteBanner = (bannerId: string) => {
    startTransition(async () => {
      const res = await deleteBannerTemplateAction(bannerId)
      if (res.error) setError(res.error)
      else router.refresh()
    })
  }

  const handleToggleStoreStatus = (storeId: string, nextStatus: SubscriptionStatus) => {
    setError(null)
    setSuccessMsg(null)
    startTransition(async () => {
      const res = await toggleStoreStatusAction(storeId, nextStatus)
      if (res.error) setError(res.error)
      else {
        setSuccessMsg('✓ Estado de suscripción actualizado.')
        router.refresh()
      }
    })
  }

  const handleToggleStorePlan = (storeId: string, nextPlan: StorePlan) => {
    setError(null)
    setSuccessMsg(null)
    startTransition(async () => {
      const res = await toggleStorePlanAction(storeId, nextPlan)
      if (res.error) setError(res.error)
      else {
        setSuccessMsg(
          nextPlan === 'PRO'
            ? '✓ Plan PRO activado para la tienda.'
            : '✓ Plan cambiado a BÁSICO.'
        )
        router.refresh()
      }
    })
  }

  const handleUpdateAssistantLimit = async (
    storeId: string,
    monthlyMessageLimit: number
  ): Promise<boolean> => {
    setError(null)
    setSuccessMsg(null)
    const res = await updateStoreAssistantLimitAction(
      storeId,
      monthlyMessageLimit
    )
    if (res.error) {
      setError(res.error)
      return false
    }
    setSuccessMsg(
      `✓ Límite mensual del asistente actualizado a ${monthlyMessageLimit.toLocaleString('es-MX')} msgs.`
    )
    router.refresh()
    return true
  }

  const handleAddAssistantMessages = async (
    storeId: string,
    messagesToAdd: AssistantMessageAddonPack
  ): Promise<
    { success: true; monthlyMessageLimit: number } | { error: string }
  > => {
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await addStoreAssistantMessagesAction({
        storeId,
        messagesToAdd,
      })
      if ('error' in res && res.error) {
        return { error: res.error }
      }
      if (!('monthlyMessageLimit' in res) || typeof res.monthlyMessageLimit !== 'number') {
        return { error: 'No se pudo agregar el paquete de mensajes IA.' }
      }
      router.refresh()
      return { success: true, monthlyMessageLimit: res.monthlyMessageLimit }
    } catch {
      return {
        error: 'No se pudo conectar con el servidor para recargar mensajes.',
      }
    }
  }

  return {
    bannerName,
    setBannerName,
    categoryHint,
    setCategoryHint,
    previewUrl,
    isUploading,
    isPending,
    error,
    successMsg,
    handleSelectBannerFile,
    handleUploadNewBanner,
    handleToggleBanner,
    handleDeleteBanner,
    handleToggleStoreStatus,
    handleToggleStorePlan,
    handleUpdateAssistantLimit,
    handleAddAssistantMessages,
  }
}