'use client'

import { useMemo, useState, useTransition } from 'react'

import { updateLoyaltySettingsAction } from './loyalty.actions'
import type { LoyaltySettings, LoyaltyType } from './loyalty.types'

function parseNumberInput(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.')
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function sameSettings(a: LoyaltySettings, b: LoyaltySettings): boolean {
  return (
    a.loyaltyEnabled === b.loyaltyEnabled &&
    a.loyaltyType === b.loyaltyType &&
    a.loyaltyTarget === b.loyaltyTarget &&
    a.loyaltyRewardDescription.trim() === b.loyaltyRewardDescription.trim() &&
    a.loyaltyRewardDiscount === b.loyaltyRewardDiscount
  )
}

export function useLoyaltySettings(initial: LoyaltySettings) {
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(initial.loyaltyEnabled)
  const [loyaltyType, setLoyaltyType] = useState<LoyaltyType>(initial.loyaltyType)
  const [target, setTarget] = useState(String(initial.loyaltyTarget || 5))
  const [rewardDescription, setRewardDescription] = useState(
    initial.loyaltyRewardDescription || ''
  )
  const [rewardDiscount, setRewardDiscount] = useState(
    initial.loyaltyRewardDiscount > 0
      ? String(initial.loyaltyRewardDiscount)
      : ''
  )

  const [saved, setSaved] = useState<LoyaltySettings>(initial)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const normalizedDraft = useMemo<LoyaltySettings>(() => {
    const parsedTarget = parseNumberInput(target)
    const parsedDiscount = parseNumberInput(rewardDiscount)
    return {
      loyaltyEnabled,
      loyaltyType,
      loyaltyTarget: parsedTarget ?? 0,
      loyaltyRewardDescription: rewardDescription.trim(),
      loyaltyRewardDiscount: parsedDiscount ?? 0,
    }
  }, [
    loyaltyEnabled,
    loyaltyType,
    target,
    rewardDescription,
    rewardDiscount,
  ])

  const isDirty = useMemo(
    () => !sameSettings(normalizedDraft, saved),
    [normalizedDraft, saved]
  )

  const handleTypeChange = (nextType: LoyaltyType) => {
    setLoyaltyType(nextType)
    setError(null)
    setSuccess(null)
  }

  const handleSave = () => {
    if (isPending) return
    setError(null)
    setSuccess(null)

    const parsedTarget = parseNumberInput(target)
    if (
      parsedTarget === null ||
      !Number.isInteger(parsedTarget) ||
      parsedTarget < 1 ||
      parsedTarget > 1000
    ) {
      setError('La meta debe ser un número entero entre 1 y 1000.')
      return
    }

    const parsedDiscount = rewardDiscount.trim()
      ? parseNumberInput(rewardDiscount)
      : 0
    if (parsedDiscount === null || parsedDiscount < 0) {
      setError('El descuento debe ser un número mayor o igual a 0.')
      return
    }

    const payload: LoyaltySettings = {
      loyaltyEnabled,
      loyaltyType,
      loyaltyTarget: parsedTarget,
      loyaltyRewardDescription: rewardDescription.trim(),
      loyaltyRewardDiscount: parsedDiscount,
    }

    startTransition(async () => {
      try {
        const result = await updateLoyaltySettingsAction(payload)
        if (result?.error) {
          setError(result.error)
          return
        }
        setSaved(payload)
        setTarget(String(payload.loyaltyTarget))
        setRewardDiscount(
          payload.loyaltyRewardDiscount > 0
            ? String(payload.loyaltyRewardDiscount)
            : ''
        )
        setSuccess('Programa de lealtad guardado.')
        setTimeout(() => setSuccess(null), 3000)
      } catch {
        setError(
          'No se pudo guardar la configuración de lealtad. Revisa tu conexión.'
        )
      }
    })
  }

  return {
    loyaltyEnabled,
    setLoyaltyEnabled: (next: boolean) => {
      setLoyaltyEnabled(next)
      setError(null)
      setSuccess(null)
    },
    loyaltyType,
    setLoyaltyType: handleTypeChange,
    target,
    setTarget,
    rewardDescription,
    setRewardDescription,
    rewardDiscount,
    setRewardDiscount,
    error,
    success,
    isPending,
    isDirty,
    handleSave,
  }
}
