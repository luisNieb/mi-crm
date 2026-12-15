'use client'

import { useMemo, useState } from 'react'

import { adjustCustomerLoyaltyAction } from './loyalty.actions'
import {
  calculateLoyaltyProgress,
  getRewardSummary,
  loyaltyUnitLabel,
} from './loyalty.progress'
import { normalizePhone } from './loyalty.phone'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
  LoyaltyProgress,
} from './loyalty.types'

export interface CustomerRow extends CustomerSnapshot {
  progress: LoyaltyProgress
  rewardSummary: string
  whatsappUrl: string
}

interface UseCustomersManagerOptions {
  initialCustomers: CustomerSnapshot[]
  loyalty: LoyaltyProgramConfig
  storeName: string
}

export function useCustomersManager({
  initialCustomers,
  loyalty,
  storeName,
}: UseCustomersManagerOptions) {
  const [customers, setCustomers] =
    useState<CustomerSnapshot[]>(initialCustomers)
  const [search, setSearch] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [adjustTarget, setAdjustTarget] = useState<CustomerSnapshot | null>(
    null
  )
  const [adjustDelta, setAdjustDelta] = useState('')
  const [adjustNotes, setAdjustNotes] = useState('')
  const [adjustError, setAdjustError] = useState<string | null>(null)
  const [isAdjusting, setIsAdjusting] = useState(false)

  const rewardSummary = useMemo(
    () =>
      getRewardSummary({
        loyaltyType: loyalty.loyaltyType,
        rewardDescription: loyalty.loyaltyRewardDescription,
        rewardDiscount: loyalty.loyaltyRewardDiscount,
      }),
    [loyalty]
  )

  const rows = useMemo<CustomerRow[]>(() => {
    const target = Math.max(1, Math.floor(loyalty.loyaltyTarget || 1))
    return customers.map((customer) => {
      const progress = calculateLoyaltyProgress({
        loyaltyType: loyalty.loyaltyType,
        target,
        stampsCount: customer.stampsCount,
        pointsBalance: customer.pointsBalance,
      })
      const digits = normalizePhone(customer.phone)
      const message = progress.isRewardReady
        ? `¡Hola ${customer.name}! 👋 Te escribimos de ${storeName}. ¡Tu recompensa "${rewardSummary}" ya está lista para canjear! Muéstranos tu tarjeta digital en tu próxima compra.`
        : `¡Hola ${customer.name}! 👋 Te escribimos de ${storeName}. Llevas ${Math.min(
            progress.current,
            progress.target
          )} de ${progress.target} ${loyaltyUnitLabel(
            loyalty.loyaltyType,
            progress.target
          )} en tu tarjeta de lealtad. Te faltan ${progress.remaining} para tu recompensa: ${rewardSummary}. ¡Te esperamos!`
      const whatsappUrl =
        digits.length === 10
          ? `https://wa.me/52${digits}?text=${encodeURIComponent(message)}`
          : ''

      return {
        ...customer,
        progress,
        rewardSummary,
        whatsappUrl,
      }
    })
  }, [customers, loyalty, rewardSummary, storeName])

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return rows
    const queryDigits = query.replace(/\D/g, '')
    return rows.filter((row) => {
      const nameMatch = row.name.toLowerCase().includes(query)
      const phoneDigits = normalizePhone(row.phone)
      const phoneMatch = queryDigits
        ? phoneDigits.includes(queryDigits)
        : false
      return nameMatch || phoneMatch
    })
  }, [rows, search])

  const summary = useMemo(
    () => ({
      total: rows.length,
      rewardsReady: rows.filter((row) => row.progress.isRewardReady).length,
      recurring: rows.filter((row) => row.ordersCount > 1).length,
    }),
    [rows]
  )

  const openAdjust = (customer: CustomerSnapshot) => {
    setFeedback(null)
    setAdjustTarget(customer)
    setAdjustDelta('')
    setAdjustNotes('')
    setAdjustError(null)
  }

  const closeAdjust = () => {
    if (isAdjusting) return
    setAdjustTarget(null)
    setAdjustDelta('')
    setAdjustNotes('')
    setAdjustError(null)
  }

  const submitAdjust = async () => {
    if (isAdjusting || !adjustTarget) return
    setAdjustError(null)

    const parsedDelta = Number(adjustDelta.trim().replace(',', '.'))
    if (!Number.isFinite(parsedDelta) || !Number.isInteger(parsedDelta)) {
      setAdjustError('Ingresa un número entero distinto de 0.')
      return
    }
    if (parsedDelta === 0) {
      setAdjustError('El ajuste no puede ser 0.')
      return
    }

    setIsAdjusting(true)
    try {
      const result = await adjustCustomerLoyaltyAction({
        customerId: adjustTarget.id,
        delta: parsedDelta,
        notes: adjustNotes.trim() || undefined,
      })
      if ('error' in result) {
        setAdjustError(result.error)
        return
      }

      setCustomers((previous) =>
        previous.map((customer) =>
          customer.id === result.customer.id ? result.customer : customer
        )
      )
      setFeedback(
        `Se actualizó la lealtad de ${result.customer.name} correctamente.`
      )
      setAdjustTarget(null)
      setAdjustDelta('')
      setAdjustNotes('')
    } catch {
      setAdjustError('No se pudo aplicar el ajuste. Revisa tu conexión.')
    } finally {
      setIsAdjusting(false)
    }
  }

  return {
    customers,
    search,
    setSearch,
    feedback,
    rows,
    filteredRows,
    summary,
    rewardSummary,
    adjustTarget,
    adjustDelta,
    setAdjustDelta,
    adjustNotes,
    setAdjustNotes,
    adjustError,
    isAdjusting,
    openAdjust,
    closeAdjust,
    submitAdjust,
  }
}
