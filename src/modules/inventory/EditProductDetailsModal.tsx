'use client'

import { useState } from 'react'

import { updateProductDetailsAction } from '@/src/app/actions/product.actions'
import { Button } from '@/src/components/ui/Button'

interface EditProductDetailsModalProps {
  productId: string
  productName: string
  initialDescription: string | null
  initialTrackStock: boolean
  onClose: () => void
  onSaved: (details: { description: string | null; trackStock: boolean }) => void
}

const MAX_DESCRIPTION_LENGTH = 500

const INVENTORY_MODES = [
  {
    value: true,
    title: 'Con control de stock (reabastecible)',
    description:
      'Descuenta existencias con cada venta y te permite reabastecer.',
  },
  {
    value: false,
    title: 'Preparado / Sin stock (siempre disponible)',
    description:
      'Ideal para platillos, bebidas o servicios preparados al momento.',
  },
] as const

export function EditProductDetailsModal({
  productId,
  productName,
  initialDescription,
  initialTrackStock,
  onClose,
  onSaved,
}: EditProductDetailsModalProps) {
  const [description, setDescription] = useState(initialDescription ?? '')
  const [trackStock, setTrackStock] = useState(initialTrackStock)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleSave = async () => {
    if (isSaving) return
    setError(null)

    const trimmedDescription = description.trim()
    if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
      setError(
        `La descripción no puede superar los ${MAX_DESCRIPTION_LENGTH} caracteres.`
      )
      return
    }

    setIsSaving(true)
    try {
      const result = await updateProductDetailsAction({
        productId,
        description: trimmedDescription || null,
        trackStock,
      })
      if (!result.success) {
        setError(result.error)
        return
      }
      onSaved({
        description: result.description,
        trackStock: result.trackStock,
      })
      onClose()
    } catch {
      setError('No se pudieron guardar los cambios. Revisa tu conexión.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSaving) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-product-details-title"
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="min-w-0">
            <h3
              id="edit-product-details-title"
              className="truncate text-sm font-extrabold text-gray-900"
            >
              Editar producto
            </h3>
            <p className="mt-0.5 truncate text-[11px] text-gray-500">
              {productName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Cerrar"
            className="cursor-pointer rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="my-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
          <div>
            <p className="mb-1.5 text-xs font-bold text-gray-900">
              Tipo de inventario
            </p>
            <div
              role="radiogroup"
              aria-label="Tipo de inventario"
              className="grid gap-2"
            >
              {INVENTORY_MODES.map((mode) => {
                const selected = trackStock === mode.value
                return (
                  <button
                    key={String(mode.value)}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isSaving}
                    onClick={() => setTrackStock(mode.value)}
                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900'
                        : 'border-gray-200 bg-white hover:bg-gray-50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-gray-900 bg-gray-900'
                          : 'border-gray-300 bg-white'
                      }`}
                    >
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold text-gray-900">
                        {mode.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">
                        {mode.description}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="product-details-description"
              className="mb-1 block text-xs font-bold text-gray-900"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="product-details-description"
              rows={4}
              maxLength={MAX_DESCRIPTION_LENGTH}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={isSaving}
              placeholder="Ej. Ingredientes, materiales o características del producto."
              className="w-full resize-y rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none disabled:bg-gray-50"
            />
            <p className="mt-1 text-right text-[10px] text-gray-400">
              {description.length}/{MAX_DESCRIPTION_LENGTH}
            </p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600"
          >
            {error}
          </p>
        )}

        <div className="flex gap-2 border-t border-gray-100 pt-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={isSaving}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            isLoading={isSaving}
            onClick={() => void handleSave()}
          >
            Guardar cambios
          </Button>
        </div>
      </div>
    </div>
  )
}
