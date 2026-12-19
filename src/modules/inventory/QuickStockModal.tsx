'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { updateProductVariantsStockAction } from './stock.actions'
import { Button } from '@/src/components/ui/Button'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import { ColorVariant } from '@/src/types/catalog'
import { getStoreLabels, StoreLabelInfo } from '@/src/lib/store-labels'

interface QuickStockModalProps {
  productId: string
  productName: string
  initialVariants: ColorVariant[]
  storeInfo?: StoreLabelInfo | null
  onClose: () => void
}

export function QuickStockModal({
  productId,
  productName,
  initialVariants,
  storeInfo,
  onClose,
}: QuickStockModalProps) {
  const { opt1, opt2, stockUnitPlural } = getStoreLabels(storeInfo)
  const router = useRouter()
  const [variants, setVariants] = useState<ColorVariant[]>(
    structuredClone(initialVariants)
  )
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const adjustQty = (vIdx: number, sIdx: number, delta: number) => {
    setVariants((prev) =>
      prev.map((v, i) => {
        if (i !== vIdx) return v
        return {
          ...v,
          sizes: v.sizes.map((s, j) => {
            if (j !== sIdx) return s
            const current = typeof s.stock === 'number' ? s.stock : 0
            const next = Math.max(0, current + delta)
            return { ...s, stock: next, available: next > 0 }
          }),
        }
      })
    )
  }

  const handleSave = () => {
    setError(null)
    startTransition(async () => {
      const res = await updateProductVariantsStockAction({
        productId,
        variants,
      })
      if (res.error) {
        setError(res.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <ResponsiveModal
      onClose={onClose}
      preventClose={isPending}
      ariaLabelledBy="quick-stock-modal-title"
      size="md"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div className="min-w-0">
          <h3
            id="quick-stock-modal-title"
            className="truncate text-sm font-extrabold text-gray-900"
          >
            Existencias: {productName}
          </h3>
            <p className="text-[11px] text-gray-500">
              Ajusta {stockUnitPlural} disponibles por {opt1.toLowerCase()} y{' '}
              {opt2.toLowerCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="my-3 flex-1 overflow-y-auto flex flex-col gap-3">
          {variants.map((variant, vIdx) => (
            <div
              key={`${variant.color}-${vIdx}`}
              className="rounded-xl border border-gray-200 p-3"
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  style={{ backgroundColor: variant.hex }}
                  className="h-3.5 w-3.5 rounded-full border border-gray-300"
                />
                <span className="text-xs font-bold text-gray-900">
                  {variant.color}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                {variant.sizes.map((s, sIdx) => {
                  const qty = typeof s.stock === 'number' ? s.stock : 0
                  return (
                    <div
                      key={`${s.size}-${sIdx}`}
                      className="flex items-center justify-between rounded-lg bg-gray-50 px-2.5 py-1.5"
                    >
                      <span className="text-xs font-semibold text-gray-800">
                        {s.size}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => adjustQty(vIdx, sIdx, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white text-sm font-bold text-gray-800 hover:bg-gray-100 cursor-pointer"
                        >
                          -
                        </button>
                        <span
                          className={`w-8 text-center text-xs font-extrabold ${
                            qty === 0 ? 'text-red-600' : 'text-gray-900'
                          }`}
                        >
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustQty(vIdx, sIdx, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white text-sm font-bold text-gray-800 hover:bg-gray-100 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <p className="mb-2 text-xs font-medium text-red-600">{error}</p>
        )}

        <div className="flex gap-2 border-t border-gray-100 pt-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="flex-1"
            isLoading={isPending}
            onClick={handleSave}
          >
            Guardar stock
          </Button>
        </div>
    </ResponsiveModal>
  )
}