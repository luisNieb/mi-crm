'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

import {
  createCouponAction,
  deleteCouponAction,
  toggleCouponAction,
} from '@/src/modules/coupons/coupon.actions'
import { generateCouponFlyerBlob } from '@/src/modules/coupons/coupon-flyer'
import type {
  CouponAdminItem,
  CouponDiscountType,
} from '@/src/modules/coupons/coupon.types'

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim().replace(',', '.')
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function getFlyerFilename(coupon: CouponAdminItem): string {
  return `cupon-${coupon.code.trim().toUpperCase()}.png`
}

interface UseCouponAdminOptions {
  storeName?: string
  storeSlug?: string
}

export function useCouponAdmin({
  storeName = '',
  storeSlug = '',
}: UseCouponAdminOptions = {}) {
  const router = useRouter()

  const [code, setCode] = useState('')
  const [discountType, setDiscountType] =
    useState<CouponDiscountType>('PERCENT')
  const [value, setValue] = useState('')
  const [minOrderAmount, setMinOrderAmount] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [busyCouponId, setBusyCouponId] = useState<string | null>(null)

  // Estado del flyer promocional en PNG
  const [flyerCoupon, setFlyerCoupon] = useState<CouponAdminItem | null>(null)
  const [flyerPreviewUrl, setFlyerPreviewUrl] = useState<string | null>(null)
  const [flyerBlob, setFlyerBlob] = useState<Blob | null>(null)
  const [isGeneratingFlyer, setIsGeneratingFlyer] = useState(false)
  const [isSharingFlyer, setIsSharingFlyer] = useState(false)
  const [flyerError, setFlyerError] = useState<string | null>(null)

  const flyerPreviewUrlRef = useRef<string | null>(null)
  const flyerRequestRef = useRef(0)

  const revokePreviewUrl = () => {
    if (flyerPreviewUrlRef.current) {
      URL.revokeObjectURL(flyerPreviewUrlRef.current)
      flyerPreviewUrlRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      flyerRequestRef.current += 1
      if (flyerPreviewUrlRef.current) {
        URL.revokeObjectURL(flyerPreviewUrlRef.current)
        flyerPreviewUrlRef.current = null
      }
    }
  }, [])

  const submitCreate = async () => {
    if (isSubmitting) return
    setError(null)
    setSuccess(null)

    if (!code.trim()) {
      setError('Escribe el código del cupón.')
      return
    }

    const numericValue = parseOptionalNumber(value)
    if (numericValue === null || numericValue <= 0) {
      setError('Ingresa un valor de descuento mayor a 0.')
      return
    }

    if (discountType === 'PERCENT' && numericValue > 100) {
      setError('El porcentaje no puede ser mayor a 100%.')
      return
    }

    const minAmount = parseOptionalNumber(minOrderAmount)
    if (minOrderAmount.trim() && (minAmount === null || minAmount < 0)) {
      setError('El monto mínimo no es válido.')
      return
    }

    const maxUsesNumber = parseOptionalNumber(maxUses)
    if (
      maxUses.trim() &&
      (maxUsesNumber === null ||
        maxUsesNumber < 1 ||
        !Number.isInteger(maxUsesNumber))
    ) {
      setError('El límite de usos debe ser un número entero mayor a 0.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await createCouponAction({
        code: code.trim().toUpperCase(),
        discountType,
        value: numericValue,
        minOrderAmount: minAmount,
        maxUses: maxUsesNumber,
        expiresAt: expiresAt || null,
      })

      if ('error' in result) {
        setError(result.error)
        return
      }

      setCode('')
      setValue('')
      setMinOrderAmount('')
      setMaxUses('')
      setExpiresAt('')
      setDiscountType('PERCENT')
      setSuccess('Cupón creado correctamente.')
      router.refresh()
    } catch {
      setError('No se pudo crear el cupón. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const toggleCoupon = async (couponId: string) => {
    if (busyCouponId) return
    setError(null)
    setSuccess(null)
    setBusyCouponId(couponId)
    try {
      const result = await toggleCouponAction(couponId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      router.refresh()
    } catch {
      setError('No se pudo actualizar el cupón.')
    } finally {
      setBusyCouponId(null)
    }
  }

  const removeCoupon = async (couponId: string) => {
    if (busyCouponId) return
    if (!window.confirm('¿Eliminar este cupón permanentemente?')) return

    setError(null)
    setSuccess(null)
    setBusyCouponId(couponId)
    try {
      const result = await deleteCouponAction(couponId)
      if ('error' in result) {
        setError(result.error)
        return
      }
      router.refresh()
    } catch {
      setError('No se pudo eliminar el cupón.')
    } finally {
      setBusyCouponId(null)
    }
  }

  const openFlyerPreview = async (coupon: CouponAdminItem) => {
    const requestId = flyerRequestRef.current + 1
    flyerRequestRef.current = requestId

    revokePreviewUrl()
    setFlyerCoupon(coupon)
    setFlyerPreviewUrl(null)
    setFlyerBlob(null)
    setFlyerError(null)
    setIsGeneratingFlyer(true)

    try {
      const blob = await generateCouponFlyerBlob({
        storeName: storeName || 'Catálogo Exprés IA',
        storeSlug,
        code: coupon.code,
        discountType: coupon.discountType,
        value: coupon.value,
        minOrderAmount: coupon.minOrderAmount,
        expiresAt: coupon.expiresAt,
      })

      if (flyerRequestRef.current !== requestId) return

      const url = URL.createObjectURL(blob)
      flyerPreviewUrlRef.current = url
      setFlyerBlob(blob)
      setFlyerPreviewUrl(url)
    } catch (err) {
      if (flyerRequestRef.current !== requestId) return
      setFlyerError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar el flyer del cupón.'
      )
    } finally {
      if (flyerRequestRef.current === requestId) {
        setIsGeneratingFlyer(false)
      }
    }
  }

  const closeFlyerPreview = () => {
    flyerRequestRef.current += 1
    revokePreviewUrl()
    setFlyerCoupon(null)
    setFlyerPreviewUrl(null)
    setFlyerBlob(null)
    setFlyerError(null)
    setIsGeneratingFlyer(false)
  }

  const downloadCouponFlyer = () => {
    if (!flyerBlob || !flyerCoupon) return

    let temporaryUrl: string | null = null
    const href = flyerPreviewUrlRef.current
    if (!href) {
      temporaryUrl = URL.createObjectURL(flyerBlob)
    }

    const link = document.createElement('a')
    link.href = href ?? temporaryUrl ?? ''
    link.download = getFlyerFilename(flyerCoupon)
    document.body.appendChild(link)
    link.click()
    link.remove()

    if (temporaryUrl) {
      const urlToRevoke = temporaryUrl
      window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 1000)
    }
  }

  const shareCouponFlyer = async () => {
    if (!flyerBlob || !flyerCoupon || isSharingFlyer) return

    const filename = getFlyerFilename(flyerCoupon)
    const file = new File([flyerBlob], filename, { type: 'image/png' })
    const origin =
      typeof window !== 'undefined' ? window.location.origin : ''
    const offer =
      flyerCoupon.discountType === 'PERCENT'
        ? `${flyerCoupon.value}% de descuento`
        : `$${flyerCoupon.value.toLocaleString('es-MX')} MXN de descuento`
    const shareText = `🎟️ ${offer} en ${
      storeName || 'nuestra tienda'
    }. Usa el código ${flyerCoupon.code} en ${origin}/${storeSlug}`

    setIsSharingFlyer(true)
    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: `Cupón ${flyerCoupon.code} · ${storeName}`,
            text: shareText,
          })
          return
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return
        }
      }

      // Fallback: descarga directa cuando Web Share API no está disponible.
      downloadCouponFlyer()
    } catch {
      downloadCouponFlyer()
    } finally {
      setIsSharingFlyer(false)
    }
  }

  return {
    code,
    setCode,
    discountType,
    setDiscountType,
    value,
    setValue,
    minOrderAmount,
    setMinOrderAmount,
    maxUses,
    setMaxUses,
    expiresAt,
    setExpiresAt,
    error,
    success,
    isSubmitting,
    busyCouponId,
    submitCreate,
    toggleCoupon,
    removeCoupon,
    flyerCoupon,
    flyerPreviewUrl,
    flyerBlob,
    isGeneratingFlyer,
    isSharingFlyer,
    flyerError,
    openFlyerPreview,
    closeFlyerPreview,
    downloadCouponFlyer,
    shareCouponFlyer,
  }
}
