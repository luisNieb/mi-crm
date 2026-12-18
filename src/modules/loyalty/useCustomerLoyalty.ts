'use client'

import { useState } from 'react'

import { lookupOrRegisterCustomerAction } from './loyalty.actions'
import { normalizePhone } from './loyalty.phone'
import { LookupOrRegisterCustomerSchema } from './loyalty.schema'
import type { PublicCustomerLoyaltySnapshot } from './loyalty.types'

export type CustomerLoyaltyStep = 'phone' | 'register' | 'card'

interface UseCustomerLoyaltyOptions {
  storeSlug: string
  hasDelivery: boolean
}

export function useCustomerLoyalty({
  storeSlug,
  hasDelivery,
}: UseCustomerLoyaltyOptions) {
  const [isOpen, setIsOpen] = useState(false)
  const [step, setStep] = useState<CustomerLoyaltyStep>('phone')
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryReferences, setDeliveryReferences] = useState('')
  const [customer, setCustomer] =
    useState<PublicCustomerLoyaltySnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const syncFromCustomer = (next: PublicCustomerLoyaltySnapshot) => {
    setCustomer(next)
    setPhone(normalizePhone(next.phone))
  }

  const openModal = () => {
    setStep('phone')
    setPhone('')
    setName('')
    setDeliveryAddress('')
    setDeliveryReferences('')
    setCustomer(null)
    setError(null)
    setInfo(null)
    setIsOpen(true)
  }

  const closeModal = () => {
    setIsOpen(false)
  }

  const backToPhone = () => {
    setStep('phone')
    setError(null)
  }

  const submitPhone = async () => {
    if (isSubmitting) return
    setError(null)
    setInfo(null)

    const parsed = LookupOrRegisterCustomerSchema.safeParse({
      storeSlug,
      phone,
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Ingresa un teléfono válido.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await lookupOrRegisterCustomerAction({
        storeSlug,
        phone: parsed.data.phone,
      })

      if ('error' in result) {
        setError(result.error)
        return
      }

      if (result.found) {
        syncFromCustomer(result.customer)
        setStep('card')
      } else {
        setPhone(parsed.data.phone)
        setName('')
        setStep('register')
      }
    } catch {
      setError('No se pudo consultar tu tarjeta. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const registerCustomer = async () => {
    if (isSubmitting) return
    setError(null)
    setInfo(null)

    const parsed = LookupOrRegisterCustomerSchema.safeParse({
      storeSlug,
      phone,
      name,
      deliveryAddress: hasDelivery ? deliveryAddress : undefined,
      deliveryReferences: hasDelivery ? deliveryReferences : undefined,
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa tus datos.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await lookupOrRegisterCustomerAction({
        storeSlug,
        phone: parsed.data.phone,
        name: parsed.data.name,
        deliveryAddress: hasDelivery ? parsed.data.deliveryAddress : undefined,
        deliveryReferences: hasDelivery
          ? parsed.data.deliveryReferences
          : undefined,
      })

      if ('error' in result) {
        setError(result.error)
        return
      }

      if (!result.found) {
        setError('No se pudo crear tu tarjeta. Intenta de nuevo.')
        return
      }

      syncFromCustomer(result.customer)
      setStep('card')
      setInfo('¡Bienvenido! Tu tarjeta digital está lista.')
    } catch {
      setError('No se pudo crear tu tarjeta. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    isOpen,
    step,
    phone,
    setPhone,
    name,
    setName,
    deliveryAddress,
    setDeliveryAddress,
    deliveryReferences,
    setDeliveryReferences,
    customer,
    error,
    info,
    isSubmitting,
    openModal,
    closeModal,
    backToPhone,
    submitPhone,
    registerCustomer,
  }
}
