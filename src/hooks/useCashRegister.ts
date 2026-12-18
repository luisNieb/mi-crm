'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import {
  addCashMovementAction,
  closeShiftAction,
  openShiftAction,
} from '@/src/modules/cash-register/cash.actions'
import { calculateCashDifference } from '@/src/modules/cash-register/cash.calculations'

export type CashModalType =
  | 'MOVEMENT_IN'
  | 'MOVEMENT_OUT'
  | 'CLOSE'
  | null

function parseAmountInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function formatMoney(value: number) {
  return `$${Math.abs(value).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function useCashRegister(expectedCash: number) {
  const router = useRouter()

  const [activeModal, setActiveModal] = useState<CashModalType>(null)
  const [openingAmount, setOpeningAmount] = useState('')
  const [openingNotes, setOpeningNotes] = useState('')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const [countedCash, setCountedCash] = useState('')
  const [closeNotes, setCloseNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timeoutId = window.setTimeout(() => setNotice(null), 5_000)
    return () => window.clearTimeout(timeoutId)
  }, [notice])

  const parsedCountedCash = parseAmountInput(countedCash)
  const liveCountedCash =
    parsedCountedCash !== null && parsedCountedCash >= 0
      ? parsedCountedCash
      : null
  const liveDifference =
    liveCountedCash !== null
      ? calculateCashDifference(liveCountedCash, expectedCash)
      : null

  const openMovementModal = useCallback((type: 'IN' | 'OUT') => {
    setError(null)
    setMovementAmount('')
    setMovementReason('')
    setActiveModal(type === 'IN' ? 'MOVEMENT_IN' : 'MOVEMENT_OUT')
  }, [])

  const openCloseModal = useCallback(() => {
    setError(null)
    setCountedCash('')
    setCloseNotes('')
    setActiveModal('CLOSE')
  }, [])

  const closeModal = useCallback(() => {
    if (isSubmitting) return
    setActiveModal(null)
    setError(null)
  }, [isSubmitting])

  const submitOpenShift = useCallback(async () => {
    if (isSubmitting) return
    setError(null)

    const amount = parseAmountInput(openingAmount)
    if (amount === null || amount < 0) {
      setError('Ingresa un fondo inicial válido.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await openShiftAction(
        amount,
        openingNotes.trim() || undefined
      )

      if ('error' in result) {
        setError(result.error)
        return
      }

      setOpeningAmount('')
      setOpeningNotes('')
      setNotice(`Turno abierto con ${formatMoney(amount)} MXN de fondo inicial.`)
      router.refresh()
    } catch {
      setError('No se pudo abrir el turno. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }, [isSubmitting, openingAmount, openingNotes, router])

  const submitCashMovement = useCallback(
    async (type: 'IN' | 'OUT') => {
      if (isSubmitting) return
      setError(null)

      const amount = parseAmountInput(movementAmount)
      if (amount === null || amount <= 0) {
        setError('El monto debe ser mayor a 0.')
        return
      }

      const reason = movementReason.trim()
      if (!reason) {
        setError('Escribe el motivo del movimiento.')
        return
      }

      setIsSubmitting(true)
      try {
        const result = await addCashMovementAction(type, amount, reason)

        if ('error' in result) {
          setError(result.error)
          return
        }

        setActiveModal(null)
        setMovementAmount('')
        setMovementReason('')
        setNotice(
          `${type === 'IN' ? 'Entrada' : 'Salida'} de ${formatMoney(
            amount
          )} MXN registrada.`
        )
        router.refresh()
      } catch {
        setError('No se pudo registrar el movimiento. Revisa tu conexión.')
      } finally {
        setIsSubmitting(false)
      }
    },
    [isSubmitting, movementAmount, movementReason, router]
  )

  const submitCloseShift = useCallback(async (): Promise<boolean> => {
    if (isSubmitting) return false
    setError(null)

    const counted = parseAmountInput(countedCash)
    if (counted === null || counted < 0) {
      setError('Ingresa el efectivo contado en caja.')
      return false
    }

    setIsSubmitting(true)
    try {
      const result = await closeShiftAction(
        counted,
        closeNotes.trim() || undefined
      )

      if ('error' in result) {
        setError(result.error)
        return false
      }

      setActiveModal(null)
      setCountedCash('')
      setCloseNotes('')
      setNotice(
        result.difference === 0
          ? 'Turno cerrado. La caja quedó cuadrada.'
          : `Turno cerrado con ${
              result.difference > 0 ? 'sobrante' : 'faltante'
            } de ${formatMoney(result.difference)} MXN.`
      )
      router.refresh()
      return true
    } catch {
      setError('No se pudo cerrar el turno. Revisa tu conexión.')
      return false
    } finally {
      setIsSubmitting(false)
    }
  }, [closeNotes, countedCash, isSubmitting, router])

  return {
    activeModal,
    openMovementModal,
    openCloseModal,
    closeModal,
    openingAmount,
    setOpeningAmount,
    openingNotes,
    setOpeningNotes,
    movementAmount,
    setMovementAmount,
    movementReason,
    setMovementReason,
    countedCash,
    setCountedCash,
    closeNotes,
    setCloseNotes,
    isSubmitting,
    error,
    notice,
    showNotice: (message: string) => setNotice(message),
    dismissNotice: () => setNotice(null),
    clearError: () => setError(null),
    liveCountedCash,
    liveDifference,
    submitOpenShift,
    submitCashMovement,
    submitCloseShift,
  }
}
