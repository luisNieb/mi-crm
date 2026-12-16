'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import {
  formatCashInput,
  formatCashMoney,
  getCashTenderedValues,
  parseCashInput,
  type CashTenderedValues,
} from '@/src/modules/orders/cash-tendered'

interface CashTenderedPanelProps {
  totalAmount: number
  onChange: (values: CashTenderedValues) => void
  disabled?: boolean
  autoFocus?: boolean
  compact?: boolean
  className?: string
}

const QUICK_DENOMINATIONS = [50, 100, 200, 500, 1000] as const

export function CashTenderedPanel({
  totalAmount,
  onChange,
  disabled = false,
  autoFocus = true,
  compact = false,
  className = '',
}: CashTenderedPanelProps) {
  const [inputValue, setInputValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const onChangeRef = useRef(onChange)

  const total = Math.max(0, totalAmount)
  const cashReceived = useMemo(
    () => parseCashInput(inputValue),
    [inputValue]
  )
  const summary = useMemo(
    () => getCashTenderedValues(total, cashReceived),
    [total, cashReceived]
  )

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  // Emitimos los valores derivados cada vez que cambian los importes; el
  // callback se lee desde un ref para no re-disparar por renders del padre.
  useEffect(() => {
    onChangeRef.current(summary)
  }, [summary])

  useEffect(() => {
    if (!autoFocus || disabled || !inputRef.current) return
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches
    ) {
      inputRef.current.focus()
    }
  }, [autoFocus, disabled])

  const setAmount = (amount: number) => {
    setInputValue(formatCashInput(amount))
  }

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value.replace(/[^\d.,]/g, '')
    setInputValue(next)
  }

  const hasAmount = cashReceived > 0
  const isComplete = summary.isValid && (cashReceived >= total || total === 0)
  const isShort = hasAmount && !summary.isValid

  return (
    <section
      className={`rounded-2xl border border-gray-200 bg-white ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
      aria-label="Pago en efectivo"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
          Total a pagar
        </span>
        <span
          className={`font-extrabold text-gray-900 ${
            compact ? 'text-xl' : 'text-2xl'
          }`}
        >
          ${formatCashMoney(total)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setAmount(total)}
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          Exacto
        </button>
        {QUICK_DENOMINATIONS.map((denomination) => {
          const isHighlighted = denomination >= total
          const isActive = cashReceived === denomination
          return (
            <button
              key={denomination}
              type="button"
              disabled={disabled}
              onClick={() => setAmount(denomination)}
              className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                isActive
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : isHighlighted
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              ${denomination.toLocaleString('es-MX')}
            </button>
          )
        })}
        <button
          type="button"
          disabled={disabled || inputValue === ''}
          onClick={() => setInputValue('')}
          className="rounded-xl px-2.5 py-2 text-xs font-bold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          Limpiar
        </button>
      </div>

      <div className="mt-3">
        <label
          htmlFor="cash-received-input"
          className="mb-1 block text-[11px] font-semibold text-gray-600"
        >
          Monto recibido
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-extrabold text-gray-500">
            $
          </span>
          <input
            ref={inputRef}
            id="cash-received-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            disabled={disabled}
            value={inputValue}
            onChange={handleInputChange}
            placeholder="0.00"
            aria-label="Monto recibido"
            className={`w-full rounded-xl border-2 bg-white pl-9 pr-3 font-extrabold text-gray-900 placeholder:text-gray-300 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-60 ${
              compact ? 'h-12 text-xl' : 'h-14 text-2xl'
            } ${
              isShort
                ? 'border-amber-400 focus:border-amber-500'
                : 'border-gray-300 focus:border-gray-900'
            }`}
          />
        </div>
      </div>

      {isComplete && (
        <div
          role="status"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-600 px-3.5 py-2.5 text-white"
        >
          <span className="text-xs font-bold">Cambio a entregar:</span>
          <span className="text-lg font-extrabold">
            ${formatCashMoney(summary.changeGiven)}
          </span>
        </div>
      )}

      {isShort && (
        <div
          role="status"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-900"
        >
          <span className="text-xs font-bold">Faltan:</span>
          <span className="text-lg font-extrabold">
            ${formatCashMoney(summary.missingAmount)}
          </span>
        </div>
      )}
    </section>
  )
}
