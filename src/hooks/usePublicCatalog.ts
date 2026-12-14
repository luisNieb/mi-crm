'use client'

import { useCallback, useMemo, useState } from 'react'

import type { PublicProduct } from '@/src/components/shared/PublicProductCard'
import { validateCouponForCartAction } from '@/src/modules/coupons/coupon.actions'
import { validateAndCalculateCoupon } from '@/src/modules/coupons/coupon.calculations'
import type { CouponSnapshot } from '@/src/modules/coupons/coupon.types'
import type { FulfillmentType } from '@/src/modules/orders/delivery.schema'

interface UsePublicCatalogOptions {
  products: PublicProduct[]
  storeSlug: string
  /** Total del carrito antes de cupón (ya con precios de mayoreo aplicados). */
  subtotal: number
  hasDelivery: boolean
  deliveryFee: number
}

interface AppliedCouponState {
  code: string
  coupon: CouponSnapshot
}

export function usePublicCatalog({
  products,
  storeSlug,
  subtotal,
  hasDelivery,
  deliveryFee,
}: UsePublicCatalogOptions) {
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL')

  const [couponInput, setCouponInputState] = useState('')
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponState | null>(null)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false)

  const [fulfillmentType, setFulfillmentTypeState] =
    useState<FulfillmentType>('PICKUP')
  const [deliveryRecipient, setDeliveryRecipient] = useState('')
  const [deliveryPhone, setDeliveryPhone] = useState('')
  const [streetName, setStreetName] = useState('')
  const [exteriorNumber, setExteriorNumber] = useState('')
  const [deliveryCity, setDeliveryCity] = useState('')
  const [deliveryReferences, setDeliveryReferences] = useState('')

  const categories = useMemo(() => {
    const unique = new Set<string>()
    for (const product of products) {
      const category = product.category?.trim()
      if (category) unique.add(category)
    }
    return Array.from(unique)
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((product) => {
      const category = product.category?.trim()
      const matchesCategory =
        selectedCategory === 'ALL' || category === selectedCategory
      if (!matchesCategory) return false
      if (!q) return true
      return (
        product.name.toLowerCase().includes(q) ||
        Boolean(product.description?.toLowerCase().includes(q))
      )
    })
  }, [products, search, selectedCategory])

  const couponCalculation = useMemo(() => {
    if (!appliedCoupon) return null
    return validateAndCalculateCoupon(
      appliedCoupon.coupon,
      subtotal,
      new Date()
    )
  }, [appliedCoupon, subtotal])

  const discountAmount =
    couponCalculation && couponCalculation.valid
      ? couponCalculation.discountAmount
      : 0
  const effectiveFulfillmentType: FulfillmentType = hasDelivery
    ? fulfillmentType
    : 'PICKUP'
  const deliveryFeeAmount =
    effectiveFulfillmentType === 'DELIVERY'
      ? Math.max(0, Number.isFinite(deliveryFee) ? deliveryFee : 0)
      : 0
  const productsTotal = Math.max(0, subtotal - discountAmount)
  const total =
    Math.round((productsTotal + deliveryFeeAmount + Number.EPSILON) * 100) /
    100
  const appliedCouponCode = appliedCoupon?.code ?? null
  const effectiveCouponError =
    couponError ??
    (couponCalculation && !couponCalculation.valid
      ? couponCalculation.error
      : null)

  const setCouponInput = useCallback((value: string) => {
    setCouponInputState(value)
    setCouponError(null)
  }, [])

  const applyCoupon = useCallback(async () => {
    if (isApplyingCoupon) return
    const code = couponInput.trim().toUpperCase()
    if (!code) {
      setCouponError('Ingresa un código de cupón.')
      return
    }

    setIsApplyingCoupon(true)
    setCouponError(null)
    try {
      const result = await validateCouponForCartAction(
        storeSlug,
        code,
        subtotal
      )

      if (!result.valid || !result.coupon) {
        setAppliedCoupon(null)
        setCouponError(result.error ?? 'Cupón inválido.')
        return
      }

      setAppliedCoupon({
        code: result.code,
        coupon: result.coupon,
      })
      setCouponInputState('')
    } catch {
      setCouponError('No se pudo validar el cupón. Intenta de nuevo.')
    } finally {
      setIsApplyingCoupon(false)
    }
  }, [couponInput, isApplyingCoupon, storeSlug, subtotal])

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null)
    setCouponError(null)
  }, [])

  const setFulfillmentType = useCallback(
    (value: FulfillmentType) => {
      if (value === 'DELIVERY' && !hasDelivery) return
      setFulfillmentTypeState(value)
    },
    [hasDelivery]
  )

  const resetCheckout = useCallback(() => {
    setAppliedCoupon(null)
    setCouponError(null)
    setCouponInputState('')
    setFulfillmentTypeState('PICKUP')
    setDeliveryRecipient('')
    setDeliveryPhone('')
    setStreetName('')
    setExteriorNumber('')
    setDeliveryCity('')
    setDeliveryReferences('')
  }, [])

  return {
    search,
    setSearch,
    selectedCategory,
    setSelectedCategory,
    categories,
    filteredProducts,
    couponInput,
    setCouponInput,
    appliedCouponCode,
    couponError: effectiveCouponError,
    isApplyingCoupon,
    discountAmount,
    total,
    applyCoupon,
    removeCoupon,
    fulfillmentType: effectiveFulfillmentType,
    setFulfillmentType,
    deliveryRecipient,
    setDeliveryRecipient,
    deliveryPhone,
    setDeliveryPhone,
    streetName,
    setStreetName,
    exteriorNumber,
    setExteriorNumber,
    deliveryCity,
    setDeliveryCity,
    deliveryReferences,
    setDeliveryReferences,
    deliveryFeeAmount,
    resetCheckout,
  }
}
