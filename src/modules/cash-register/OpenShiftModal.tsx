'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/src/components/ui/Button'
import { openShiftAction } from './cash.actions'

interface OpenShiftModalProps {
  onClose: () => void
  onOpened?: () => void
}

function parseAmount(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function OpenShiftModal({ onClose, onOpened }: OpenShiftModalProps) {
  const router = useRouter()
  const [openingAmount, setOpeningAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isSubmitting) return
    setError(null)

    const amount = parseAmount(openingAmount)
    if (amount === null || amount < 0) {
      setError('Ingresa un fondo inicial válido.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await openShiftAction(amount, notes.trim() || undefined)
      if ('error' in result) {
        setError(result.error)
        return
      }

      onOpened?.()
      router.refresh()
      onClose()
    } catch {
      setError('No se pudo abrir el turno. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              Abrir caja
            </h3>
            <p className="mt-0.5 text-[11px] text-gray-500">
              Ingresa el fondo inicial para comenzar a registrar ventas.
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
              htmlFor="quick-opening-amount"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Fondo inicial en caja ($ MXN)
            </label>
            <input
              id="quick-opening-amount"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={openingAmount}
              onChange={(event) => setOpeningAmount(event.target.value)}
              placeholder="0.00"
              className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="quick-opening-notes"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Notas (opcional)
            </label>
            <input
              id="quick-opening-notes"
              type="text"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ej. Turno matutino, fondo de cambio..."
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
            />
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
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
              isLoading={isSubmitting}
            >
              Abrir caja
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
