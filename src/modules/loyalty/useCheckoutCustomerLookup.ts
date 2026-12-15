'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { lookupCustomerForCheckoutAction } from './loyalty.actions'
import { isValidPhone, normalizePhone } from './loyalty.phone'
import type { LoyaltyType } from './loyalty.types'

export interface CheckoutCustomerMatch {
  id: string
  name: string
  phone: string
  deliveryAddress: string | null
  deliveryReferences: string | null
  stampsCount: number
  pointsBalance: number
  canRedeem: boolean
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}

interface UseCheckoutCustomerLookupOptions {
  storeSlug: string
  onMatch?: (customer: CheckoutCustomerMatch) => void
}

export function useCheckoutCustomerLookup({
  storeSlug,
  onMatch,
}: UseCheckoutCustomerLookupOptions) {
  const [matchedCustomer, setMatchedCustomer] =
    useState<CheckoutCustomerMatch | null>(null)
  const [notFoundPhone, setNotFoundPhone] = useState<string | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestRef = useRef(0)

  const lookup = useCallback(
    (rawPhone: string) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }

      const requestId = ++requestRef.current
      const normalizedPhone = normalizePhone(rawPhone)

      setMatchedCustomer(null)
      setNotFoundPhone(null)
      setIsLookingUp(false)

      if (!storeSlug || !isValidPhone(normalizedPhone)) {
        return
      }

      timerRef.current = setTimeout(async () => {
        if (requestId !== requestRef.current) return
        setIsLookingUp(true)
        try {
          const result = await lookupCustomerForCheckoutAction(
            storeSlug,
            normalizedPhone
          )
          if (requestId !== requestRef.current) return
          if ('found' in result && result.found) {
            setMatchedCustomer(result.customer)
            onMatch?.(result.customer)
          } else {
            setNotFoundPhone(normalizedPhone)
          }
        } catch {
          // El autollenado es best-effort; no bloquea el pedido.
        } finally {
          if (requestId === requestRef.current) setIsLookingUp(false)
        }
      }, 450)
    },
    [storeSlug, onMatch]
  )

  const reset = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    requestRef.current += 1
    setMatchedCustomer(null)
    setNotFoundPhone(null)
    setIsLookingUp(false)
  }, [])

  useEffect(() => {
    return () => {
      requestRef.current += 1
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return {
    matchedCustomer,
    notFoundPhone,
    isLookingUp,
    lookup,
    reset,
  }
}
