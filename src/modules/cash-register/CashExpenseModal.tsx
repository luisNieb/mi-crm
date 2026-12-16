'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/src/components/ui/Button'
import { recordCashExpenseAction } from './cash.actions'
import {
  CASH_EXPENSE_CATEGORIES,
  type CashExpenseCategory,
} from './cash.types'

interface CashExpenseModalProps {
  hasOpenShift: boolean
  onClose: () => void
  onSuccess?: (message: string) => void
}

function parseAmount(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function formatMoney(value: number): string {
  return `$${value.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function CashExpenseModal({
  hasOpenShift,
  onClose,
  onSuccess,
}: CashExpenseModalProps) {
  const router = useRouter()
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<CashExpenseCategory>('Insumos')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isSubmitting) return
    setError(null)

    const parsedAmount = parseAmount(amount)
    if (parsedAmount === null || parsedAmount <= 0) {
      setError('Ingresa un monto mayor a 0.')
      return
    }
    if (!description.trim()) {
      setError('Describe el gasto realizado.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await recordCashExpenseAction({
        amount: parsedAmount,
        category,
        description: description.trim(),
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      onSuccess?.(
        result.deductedFromCash
          ? `Gasto de ${formatMoney(parsedAmount)} registrado y descontado de la caja abierta.`
          : `Gasto de ${formatMoney(parsedAmount)} registrado en el libro de la tienda.`
      )
      router.refresh()
      onClose()
    } catch {
      setError('No se pudo registrar el gasto. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              Registrar gasto operativo
            </h3>
            <p className="mt-0.5 text-[11px] text-gray-500">
              {hasOpenShift
                ? 'Se registrará en el turno abierto y se descontará del efectivo esperado.'
                : 'No hay turno abierto: se guardará en el libro de gastos de la tienda.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar"
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <form className="mt-4 flex flex-col gap-3" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="expense-category"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Categoría
            </label>
            <select
              id="expense-category"
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as CashExpenseCategory)
              }
              className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 focus:border-gray-900 focus:outline-none"
            >
              {CASH_EXPENSE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="expense-amount"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Monto ($ MXN)
            </label>
            <input
              id="expense-amount"
              type="number"
              inputMode="decimal"
              min={0.01}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="expense-description"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Descripción
            </label>
            <input
              id="expense-description"
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Ej. Envío de pedido, recibo de luz, bolsas..."
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div
            className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${
              hasOpenShift
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-gray-200 bg-gray-50 text-gray-600'
            }`}
          >
            {hasOpenShift
              ? 'Este gasto generará una salida de efectivo en el turno abierto.'
              : 'Sin turno abierto no se modifica el efectivo en caja.'}
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-red-600 hover:bg-red-700"
              isLoading={isSubmitting}
            >
              Guardar gasto
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
