'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'

import { updateProductDetailsAction } from '@/src/app/actions/product.actions'
import { Button } from '@/src/components/ui/Button'
import {
  MAX_PRODUCT_DESCRIPTION_LENGTH,
  MAX_PRODUCT_NAME_LENGTH,
  ProductNameSchema,
} from './inventory.schema'

interface EditProductDetailsModalProps {
  productId: string
  productName: string
  initialDescription: string | null
  initialTrackStock: boolean
  onClose: () => void
  onSaved: (details: {
    name: string
    description: string | null
    trackStock: boolean
  }) => void
}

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

function validateProductName(value: string): string | null {
  const parsed = ProductNameSchema.safeParse(value)
  return parsed.success
    ? null
    : (parsed.error.issues[0]?.message ??
        'Escribe el nombre del producto o insumo.')
}

export function EditProductDetailsModal({
  productId,
  productName,
  initialDescription,
  initialTrackStock,
  onClose,
  onSaved,
}: EditProductDetailsModalProps) {
  const [name, setName] = useState(productName)
  const [nameError, setNameError] = useState<string | null>(null)
  const [description, setDescription] = useState(initialDescription ?? '')
  const [trackStock, setTrackStock] = useState(initialTrackStock)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    nameInputRef.current?.focus()
    return () => {
      if (opener && opener.isConnected) {
        opener.focus()
      }
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSaving])

  const handleSave = async (event?: FormEvent) => {
    event?.preventDefault()
    if (isSaving) return
    setError(null)

    const nextNameError = validateProductName(name)
    if (nextNameError) {
      setNameError(nextNameError)
      return
    }
    setNameError(null)

    const trimmedName = name.trim()
    const trimmedDescription = description.trim()
    if (trimmedDescription.length > MAX_PRODUCT_DESCRIPTION_LENGTH) {
      setError(
        `La descripción no puede superar los ${MAX_PRODUCT_DESCRIPTION_LENGTH} caracteres.`
      )
      return
    }

    setIsSaving(true)
    try {
      const result = await updateProductDetailsAction({
        productId,
        name: trimmedName,
        description: trimmedDescription || null,
        trackStock,
      })
      if (!result.success) {
        setError(result.error)
        return
      }
      onSaved({
        name: result.name,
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
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm font-bold text-gray-500 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <form
          onSubmit={(event) => void handleSave(event)}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="my-4 flex-1 space-y-4 overflow-y-auto pr-0.5">
            <div>
              <label
                htmlFor="product-details-name"
                className="mb-1 block text-xs font-bold text-gray-900"
              >
                Nombre del producto
              </label>
              <input
                ref={nameInputRef}
                id="product-details-name"
                type="text"
                required
                maxLength={MAX_PRODUCT_NAME_LENGTH}
                value={name}
                onChange={(event) => {
                  const next = event.target.value
                  setName(next)
                  if (nameError) {
                    setNameError(validateProductName(next))
                  }
                }}
                onBlur={() => setNameError(validateProductName(name))}
                disabled={isSaving}
                aria-invalid={Boolean(nameError)}
                aria-describedby={
                  nameError ? 'product-details-name-error' : undefined
                }
                placeholder="Ej. Café Americano 12 oz"
                className={`h-10 w-full rounded-xl border px-3 text-sm text-gray-900 placeholder:text-text-muted focus:outline-none disabled:bg-gray-50 ${
                  nameError
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-gray-300 focus:border-gray-900'
                }`}
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                {nameError ? (
                  <p
                    id="product-details-name-error"
                    role="alert"
                    className="text-[11px] font-semibold text-red-600"
                  >
                    {nameError}
                  </p>
                ) : (
                  <span />
                )}
                <p className="text-xs text-gray-500">
                  {name.length}/{MAX_PRODUCT_NAME_LENGTH}
                </p>
              </div>
            </div>

            <fieldset disabled={isSaving} className="min-w-0">
              <legend className="mb-1.5 text-xs font-bold text-gray-900">
                Tipo de inventario
              </legend>
              <div className="grid gap-2">
                {INVENTORY_MODES.map((mode) => {
                  const selected = trackStock === mode.value
                  return (
                    <label
                      key={String(mode.value)}
                      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gray-900 has-[:focus-visible]:ring-offset-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 ${
                        selected
                          ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900'
                          : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="product-inventory-mode"
                        value={String(mode.value)}
                        checked={selected}
                        disabled={isSaving}
                        onChange={() => setTrackStock(mode.value)}
                        className="sr-only"
                      />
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
                    </label>
                  )
                })}
              </div>
            </fieldset>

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
                maxLength={MAX_PRODUCT_DESCRIPTION_LENGTH}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                disabled={isSaving}
                placeholder="Ej. Ingredientes, materiales o características del producto."
                className="w-full resize-y rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none disabled:bg-gray-50"
              />
              <p className="mt-1 text-right text-xs text-gray-500">
                {description.length}/{MAX_PRODUCT_DESCRIPTION_LENGTH}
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
              type="submit"
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
              isLoading={isSaving}
              disabled={isSaving}
            >
              Guardar cambios
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
