'use client'

import { useState } from 'react'

import {
  lookupOrRegisterCustomerAction,
  updateCustomerProfileAction,
} from './loyalty.actions'
import { normalizePhone } from './loyalty.phone'
import {
  LookupOrRegisterCustomerSchema,
  UpdateCustomerProfileSchema,
} from './loyalty.schema'
import type { CustomerSnapshot } from './loyalty.types'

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
  const [customer, setCustomer] = useState<CustomerSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)

  const syncFromCustomer = (next: CustomerSnapshot) => {
    setCustomer(next)
    setPhone(normalizePhone(next.phone))
    setName(next.name)
    setDeliveryAddress(next.deliveryAddress ?? '')
    setDeliveryReferences(next.deliveryReferences ?? '')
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

  const saveProfile = async () => {
    if (isSavingProfile || !customer) return
    setError(null)
    setInfo(null)

    const parsed = UpdateCustomerProfileSchema.safeParse({
      storeSlug,
      phone: customer.phone,
      name,
      deliveryAddress: hasDelivery ? deliveryAddress : undefined,
      deliveryReferences: hasDelivery ? deliveryReferences : undefined,
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa tus datos.')
      return
    }

    setIsSavingProfile(true)
    try {
      const result = await updateCustomerProfileAction({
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

      syncFromCustomer(result.customer)
      setInfo('Tus datos se guardaron correctamente.')
    } catch {
      setError('No se pudieron guardar tus datos. Revisa tu conexión.')
    } finally {
      setIsSavingProfile(false)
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
    isSavingProfile,
    openModal,
    closeModal,
    backToPhone,
    submitPhone,
    registerCustomer,
    saveProfile,
  }
}
