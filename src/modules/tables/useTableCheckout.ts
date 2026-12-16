'use client'

import { useMemo, useState } from 'react'

import { validateAndCalculateCoupon } from '@/src/modules/coupons/coupon.calculations'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
} from '@/src/modules/loyalty/loyalty.types'
import {
  getCashTenderedValues,
  type CashTenderedValues,
} from '@/src/modules/orders/cash-tendered'
import { checkoutTableSessionAction } from './table.actions'
import {
  buildTableCheckoutLines,
  getTableItemPendingQuantity,
  roundCurrency,
} from './table.service'
import type {
  CheckoutTableSessionResult,
  TableBoardCoupon,
  TableBoardTable,
  TableSessionDTO,
} from './table.types'

export type TableCheckoutMode = 'FULL' | 'SPLIT_ITEMS'
export type TableTipOption = '0' | '10' | '15' | 'custom'

interface UseTableCheckoutOptions {
  table: TableBoardTable
  session: TableSessionDTO
  coupons: TableBoardCoupon[]
  loyalty: LoyaltyProgramConfig
  onCompleted: (
    result: Extract<CheckoutTableSessionResult, { success: true }>
  ) => void
}

export function useTableCheckout({
  table,
  session,
  coupons,
  loyalty,
  onCompleted,
}: UseTableCheckoutOptions) {
  const [mode, setModeState] = useState<TableCheckoutMode>('FULL')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH')
  const [selectedCustomer, setSelectedCustomerState] =
    useState<CustomerSnapshot | null>(null)
  const [redeemReward, setRedeemRewardState] = useState(false)
  const [couponCode, setCouponCodeState] = useState('')
  const [tipOption, setTipOptionState] = useState<TableTipOption>('0')
  const [customTip, setCustomTipState] = useState('')
  const [splitQuantities, setSplitQuantities] = useState<
    Record<string, number>
  >({})
  const [cashTendered, setCashTendered] = useState<CashTenderedValues>(() =>
    getCashTenderedValues(0, 0)
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [completed, setCompleted] = useState<
    Extract<CheckoutTableSessionResult, { success: true }> | null
  >(null)

  const pendingItems = useMemo(
    () =>
      session.items
        .map((item) => ({
          item,
          pendingQuantity: getTableItemPendingQuantity(item),
        }))
        .filter(
          (entry) =>
            entry.item.status !== 'CANCELLED' && entry.pendingQuantity > 0
        ),
    [session.items]
  )

  const selectedSplitItems = useMemo(
    () =>
      pendingItems
        .map(({ item }) => ({
          itemId: item.id,
          quantityToPay: splitQuantities[item.id] ?? 0,
        }))
        .filter((entry) => entry.quantityToPay > 0),
    [pendingItems, splitQuantities]
  )

  const linesResult = useMemo(
    () =>
      buildTableCheckoutLines(
        session.items,
        mode,
        mode === 'SPLIT_ITEMS' ? selectedSplitItems : []
      ),
    [mode, selectedSplitItems, session.items]
  )

  const lines = linesResult.success ? linesResult.lines : []
  const subtotal = linesResult.success ? linesResult.subtotal : 0
  const selectionError = linesResult.success ? null : linesResult.error

  const normalizedCouponCode = couponCode.trim().toUpperCase()
  const matchedCoupon = useMemo(() => {
    if (!normalizedCouponCode) return null
    return (
      coupons.find(
        (coupon) =>
          coupon.code.trim().toUpperCase() === normalizedCouponCode
      ) ?? null
    )
  }, [coupons, normalizedCouponCode])

  const couponValidation = useMemo(() => {
    if (!normalizedCouponCode || !linesResult.success) {
      return { discountAmount: 0, couponError: null as string | null }
    }

    const validation = validateAndCalculateCoupon(
      matchedCoupon,
      subtotal,
      new Date()
    )
    if (!validation.valid) {
      return {
        discountAmount: 0,
        couponError: validation.error,
      }
    }
    return {
      discountAmount: validation.discountAmount,
      couponError: null,
    }
  }, [
    linesResult.success,
    matchedCoupon,
    normalizedCouponCode,
    subtotal,
  ])

  const parsedCustomTip = useMemo(() => {
    const trimmed = customTip.trim().replace(',', '.')
    if (!trimmed) return 0
    const value = Number(trimmed)
    if (!Number.isFinite(value) || value < 0) return null
    return roundCurrency(value)
  }, [customTip])

  const isCustomTipValid =
    tipOption !== 'custom' || parsedCustomTip !== null

  const discountedBase = Math.max(
    0,
    subtotal - couponValidation.discountAmount
  )
  const tipAmount =
    tipOption === '0'
      ? 0
      : tipOption === '10'
        ? roundCurrency(discountedBase * 0.1)
        : tipOption === '15'
          ? roundCurrency(discountedBase * 0.15)
          : parsedCustomTip ?? 0

  const canRedeemReward = Boolean(
    loyalty.loyaltyEnabled &&
      selectedCustomer &&
      (loyalty.loyaltyType === 'STAMPS'
        ? selectedCustomer.stampsCount >= loyalty.loyaltyTarget
        : selectedCustomer.pointsBalance >= loyalty.loyaltyTarget)
  )
  const loyaltyDiscountAmount =
    redeemReward && canRedeemReward
      ? roundCurrency(
          Math.min(
            discountedBase,
            Math.max(0, Number(loyalty.loyaltyRewardDiscount) || 0)
          )
        )
      : 0
  const totalAmount = roundCurrency(
    Math.max(0, discountedBase - loyaltyDiscountAmount) + tipAmount
  )
  const resolvedCashTendered = useMemo(
    () => getCashTenderedValues(totalAmount, cashTendered.cashReceived),
    [totalAmount, cashTendered.cashReceived]
  )
  const canSubmit =
    linesResult.success &&
    !couponValidation.couponError &&
    isCustomTipValid &&
    !(redeemReward && !canRedeemReward) &&
    (paymentMethod !== 'CASH' || resolvedCashTendered.isValid) &&
    !isSubmitting

  const setSelectedCustomer = (customer: CustomerSnapshot | null) => {
    setError(null)
    setSelectedCustomerState(customer)
    setRedeemRewardState(false)
  }

  const setRedeemReward = (value: boolean) => {
    setError(null)
    if (!canRedeemReward) return
    setRedeemRewardState(value)
  }

  const setMode = (next: TableCheckoutMode) => {
    setError(null)
    setModeState(next)
    if (next === 'SPLIT_ITEMS') {
      setSplitQuantities({})
    }
  }

  const setCouponCode = (value: string) => {
    setError(null)
    setCouponCodeState(value)
  }

  const setTipOption = (value: TableTipOption) => {
    setError(null)
    setTipOptionState(value)
  }

  const setCustomTip = (value: string) => {
    setError(null)
    setCustomTipState(value)
  }

  const updateSplitQuantity = (itemId: string, delta: number) => {
    const entry = pendingItems.find(({ item }) => item.id === itemId)
    if (!entry) return
    setError(null)
    setSplitQuantities((previous) => {
      const current = previous[itemId] ?? 0
      const next = Math.max(
        0,
        Math.min(entry.pendingQuantity, current + delta)
      )
      return { ...previous, [itemId]: next }
    })
  }

  const submitCheckout = async (): Promise<Extract<
    CheckoutTableSessionResult,
    { success: true }
  > | null> => {
    if (!canSubmit) {
      if (selectionError) setError(selectionError)
      else if (couponValidation.couponError) {
        setError(couponValidation.couponError)
      } else if (!isCustomTipValid) {
        setError('Ingresa una propina válida (0 o mayor).')
      } else if (paymentMethod === 'CASH' && !resolvedCashTendered.isValid) {
        setError('Ingresa un monto recibido igual o mayor al total a pagar.')
      }
      return null
    }

    setIsSubmitting(true)
    setError(null)

    try {
      const result = await checkoutTableSessionAction({
        sessionId: session.id,
        mode,
        paymentMethod,
        couponCode: normalizedCouponCode || null,
        tipAmount,
        splitItems:
          mode === 'SPLIT_ITEMS' ? selectedSplitItems : undefined,
        customerId: selectedCustomer?.id ?? null,
        redeemReward: redeemReward && canRedeemReward,
        cashReceived:
          paymentMethod === 'CASH' ? resolvedCashTendered.cashReceived : null,
        changeGiven:
          paymentMethod === 'CASH' ? resolvedCashTendered.changeGiven : null,
      })

      if ('error' in result) {
        setError(result.error)
        return null
      }

      setCompleted(result)
      onCompleted(result)
      return result
    } catch {
      setError('No se pudo cobrar la cuenta. Revisa tu conexión.')
      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    table,
    session,
    mode,
    setMode,
    paymentMethod,
    setPaymentMethod,
    selectedCustomer,
    setSelectedCustomer,
    redeemReward,
    setRedeemReward,
    canRedeemReward,
    loyaltyDiscountAmount,
    couponCode,
    setCouponCode,
    couponError: couponValidation.couponError,
    discountAmount: couponValidation.discountAmount,
    tipOption,
    setTipOption,
    customTip,
    setCustomTip,
    isCustomTipValid,
    tipAmount,
    splitQuantities,
    updateSplitQuantity,
    pendingItems,
    lines,
    selectionError,
    subtotal,
    totalAmount,
    cashTendered: resolvedCashTendered,
    setCashTendered,
    canSubmit,
    isSubmitting,
    error,
    completed,
    submitCheckout,
  }
}
