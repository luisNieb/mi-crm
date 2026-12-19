'use client'

import { useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import {
  AddonEditorList,
  createEditableAddon,
  toAddonPayload,
  type EditableAddon,
} from '@/src/modules/products/components/AddonEditorList'
import { updateProductAddonsAction } from './inventory.actions'
import type { ProductAddonRecord } from './inventory.types'

interface ProductAddonsModalProps {
  productId: string
  productName: string
  initialAddons: ProductAddonRecord[]
  onClose: () => void
  onSaved?: (addons: ProductAddonRecord[]) => void
}

export function ProductAddonsModal({
  productId,
  productName,
  initialAddons,
  onClose,
  onSaved,
}: ProductAddonsModalProps) {
  const [addons, setAddons] = useState<EditableAddon[]>(() =>
    [...initialAddons]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((addon) =>
        createEditableAddon({
          id: addon.id,
          name: addon.name,
          price: String(addon.price),
          isAvailable: addon.isAvailable,
        })
      )
  )
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleSave = async () => {
    if (isSaving) return
    setError(null)

    const parsedAddons = toAddonPayload(addons)
    if (!parsedAddons.ok) {
      setError(parsedAddons.error)
      return
    }

    setIsSaving(true)
    try {
      const result = await updateProductAddonsAction({
        productId,
        addons: parsedAddons.addons.map((addon, index) => ({
          ...addon,
          sortOrder: index,
        })),
      })
      if (!result.success) {
        setError(result.error)
        return
      }
      onSaved?.(result.addons)
      onClose()
    } catch {
      setError('No se pudieron guardar los extras. Revisa tu conexión.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <ResponsiveModal
      onClose={onClose}
      preventClose={isSaving}
      ariaLabelledBy="product-addons-modal-title"
      size="lg"
    >
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
        <div className="min-w-0">
          <h3
            id="product-addons-modal-title"
            className="truncate text-sm font-extrabold text-gray-900"
          >
            Extras · {productName}
          </h3>
            <p className="mt-0.5 text-[11px] text-gray-500">
              Modificadores opcionales que verás en catálogo, POS y mesas.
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

        <div className="my-4 flex-1 overflow-y-auto pr-0.5">
          <AddonEditorList
            addons={addons}
            onChange={setAddons}
            disabled={isSaving}
          />
        </div>

        {error && (
          <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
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
            Guardar extras
          </Button>
        </div>
    </ResponsiveModal>
  )
}
