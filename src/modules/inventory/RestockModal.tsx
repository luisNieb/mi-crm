'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/src/components/ui/Button'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import type { ColorVariant } from '@/src/types/catalog'
import { restockProductAction } from './inventory.actions'

interface RestockModalProps {
  product: {
    id: string
    name: string
    isInternalSupply: boolean
    unitCost: number | null
    variants: ColorVariant[]
  }
  openCashShiftId: string | null
  onClose: () => void
  onSuccess?: (message: string) => void
}

function parseNumber(value: string): number | null {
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

export function RestockModal({
  product,
  openCashShiftId,
  onClose,
  onSuccess,
}: RestockModalProps) {
  const router = useRouter()
  const combos = useMemo(() => {
    const list: { key: string; color: string; size: string }[] = []
    for (const variant of product.variants) {
      for (const sizeObj of variant.sizes) {
        list.push({
          key: `${variant.color}::${sizeObj.size}`,
          color: variant.color,
          size: sizeObj.size,
        })
      }
    }
    return list
  }, [product.variants])

  const [comboKey, setComboKey] = useState(combos[0]?.key ?? '')
  const [quantity, setQuantity] = useState('')
  const [totalCost, setTotalCost] = useState('')
  const [notes, setNotes] = useState('')
  const [deductFromCash, setDeductFromCash] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const parsedQuantity = parseNumber(quantity)
  const parsedTotalCost = parseNumber(totalCost)
  const unitCostPreview =
    parsedQuantity !== null &&
    parsedQuantity > 0 &&
    parsedTotalCost !== null &&
    parsedTotalCost >= 0
      ? parsedTotalCost / parsedQuantity
      : null

  const selectedCombo =
    combos.find((combo) => combo.key === comboKey) ?? combos[0] ?? null

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isSubmitting) return
    setError(null)

    const qty = parseNumber(quantity)
    if (qty === null || !Number.isInteger(qty) || qty <= 0) {
      setError('Ingresa una cantidad entera mayor a 0.')
      return
    }

    const cost = parseNumber(totalCost)
    if (cost === null || cost < 0) {
      setError('Ingresa un costo total válido (0 o mayor).')
      return
    }

    if (deductFromCash && !openCashShiftId) {
      setError('No hay un turno de caja abierto para descontar la compra.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await restockProductAction({
        productId: product.id,
        quantityAdded: qty,
        totalCost: cost,
        notes: notes.trim() || null,
        deductFromCash,
        color: selectedCombo?.color ?? null,
        size: selectedCombo?.size ?? null,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      onSuccess?.(
        `${product.name}: +${qty} unidades. Costo unitario ${formatMoney(result.unitCost)}.`
      )
      router.refresh()
      onClose()
    } catch {
      setError('No se pudo registrar el reabastecimiento. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ResponsiveModal
      onClose={onClose}
      preventClose={isSubmitting}
      ariaLabelledBy="restock-modal-title"
      size="md"
    >
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
        <div className="min-w-0">
          <h3
            id="restock-modal-title"
            className="truncate text-sm font-extrabold text-gray-900"
          >
            Reabastecer: {product.name}
          </h3>
            <p className="mt-0.5 text-[11px] text-gray-500">
              {product.isInternalSupply ? 'Insumo interno' : 'Producto de venta'}
              {product.unitCost !== null
                ? ` · Último costo unitario ${formatMoney(product.unitCost)}`
                : ''}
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

        <form
          className="mt-4 flex flex-col gap-3 overflow-y-auto"
          onSubmit={handleSubmit}
        >
          {combos.length > 1 && (
            <div>
              <label
                htmlFor="restock-variant"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Variante a reabastecer
              </label>
              <select
                id="restock-variant"
                value={comboKey}
                onChange={(event) => setComboKey(event.target.value)}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 focus:border-gray-900 focus:outline-none"
              >
                {combos.map((combo) => (
                  <option key={combo.key} value={combo.key}>
                    {combo.color} · {combo.size}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="restock-quantity"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Cantidad agregada
              </label>
              <input
                id="restock-quantity"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                placeholder="Ej. 50"
                className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="restock-total-cost"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Costo total de la compra
              </label>
              <input
                id="restock-total-cost"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={totalCost}
                onChange={(event) => setTotalCost(event.target.value)}
                placeholder="0.00"
                className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs">
            <span className="font-semibold text-gray-600">Costo unitario</span>
            <span className="font-extrabold text-gray-900">
              {unitCostPreview !== null ? formatMoney(unitCostPreview) : '—'}
            </span>
          </div>

          <div>
            <label
              htmlFor="restock-notes"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Notas (opcional)
            </label>
            <input
              id="restock-notes"
              type="text"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ej. Proveedor, factura, lote..."
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
            />
          </div>

          <label
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
              openCashShiftId
                ? 'cursor-pointer border-amber-200 bg-amber-50 text-amber-900'
                : 'border-gray-200 bg-gray-50 text-gray-500'
            }`}
          >
            <input
              type="checkbox"
              checked={deductFromCash}
              disabled={!openCashShiftId || isSubmitting}
              onChange={(event) => setDeductFromCash(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-gray-900 cursor-pointer disabled:cursor-not-allowed"
            />
            <span>
              <span className="block font-bold">
                Descontar compra de la caja abierta actual
              </span>
              <span className="mt-0.5 block text-[10px] opacity-80">
                {openCashShiftId
                  ? 'Se registrará una salida de efectivo en el turno abierto.'
                  : 'No hay un turno de caja abierto en este momento.'}
              </span>
            </span>
          </label>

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
              Guardar reabastecimiento
            </Button>
          </div>
        </form>
    </ResponsiveModal>
  )
}
