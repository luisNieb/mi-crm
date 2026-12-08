'use client'

import { InventoryProduct } from '@/src/hooks/useInventoryManager'
import { useState } from 'react'
import { Switch } from '../ui/Switch'
import { Button } from '../ui/Button'
import { Chip } from '../ui/Chip'

interface InventoryProductCardProps {
  product: InventoryProduct
  isSelected: boolean
  isBusy: boolean
  onToggleSelect: (id: string) => void
  onToggleActive: (id: string, next: boolean) => void
  onToggleSize: (id: string, color: string, size: string) => void
  onSavePrices: (id: string, retail: number, wholesale: number) => void
}

export function InventoryProductCard({
  product,
  isSelected,
  isBusy,
  onToggleSelect,
  onToggleActive,
  onToggleSize,
  onSavePrices,
}: InventoryProductCardProps) {
  const [isEditingPrice, setIsEditingPrice] = useState(false)
  const [retailInput, setRetailInput] = useState(String(product.retailPrice))
  const [wholesaleInput, setWholesaleInput] = useState(String(product.wholesalePrice))

  const handleSave = () => {
    const r = Math.max(0, Number(retailInput) || 0)
    const w = Math.max(0, Number(wholesaleInput) || 0)
    onSavePrices(product.id, r, w)
    setIsEditingPrice(false)
  }

  return (
    <article
      className={`rounded-2xl border bg-white p-3.5 shadow-2xs transition-all ${
        isSelected
          ? 'border-gray-900 ring-1 ring-gray-900'
          : product.isActive
          ? 'border-gray-200'
          : 'border-gray-200 bg-gray-50/75 opacity-80'
      }`}
    >
      {/* Fila superior: Checkbox + Foto + Título/Precios + Switch */}
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect(product.id)}
          aria-label={`Seleccionar ${product.name}`}
          className="mt-1 h-5 w-5 rounded border-gray-300 text-gray-900 focus:ring-gray-900 cursor-pointer"
        />

        <img
          src={product.processedImage}
          alt={product.name}
          className="h-16 w-16 shrink-0 rounded-xl border border-gray-100 object-cover bg-gray-100"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-sm font-semibold text-gray-900">
              {product.name}
            </h3>
            <Switch
              checked={product.isActive}
              disabled={isBusy}
              label={`Activar o pausar ${product.name}`}
              onChange={(next) => onToggleActive(product.id, next)}
            />
          </div>

          {product.category && (
            <span className="inline-block text-xs text-gray-500">
              {product.category}
            </span>
          )}

          {/* Precios o Editor Inline */}
          {!isEditingPrice ? (
            <button
              type="button"
              onClick={() => {
                setRetailInput(String(product.retailPrice))
                setWholesaleInput(String(product.wholesalePrice))
                setIsEditingPrice(true)
              }}
              className="mt-1.5 flex items-center gap-2 rounded-lg bg-gray-50 px-2 py-1 text-xs hover:bg-gray-100 cursor-pointer"
            >
              <span className="text-gray-600">
                Menudeo: <strong className="text-gray-900">${product.retailPrice}</strong>
              </span>
              <span className="text-gray-300">|</span>
              <span className="text-emerald-700">
                Mayoreo: <strong>${product.wholesalePrice}</strong>
              </span>
              <span className="ml-1 text-[11px] text-gray-400">✎</span>
            </button>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-gray-600">
                Men:
                <input
                  type="number"
                  inputMode="numeric"
                  value={retailInput}
                  onChange={(e) => setRetailInput(e.target.value)}
                  className="h-8 w-20 rounded-lg border border-gray-300 px-2 text-xs font-semibold text-gray-900"
                />
              </label>
              <label className="flex items-center gap-1 text-xs text-emerald-700">
                May:
                <input
                  type="number"
                  inputMode="numeric"
                  value={wholesaleInput}
                  onChange={(e) => setWholesaleInput(e.target.value)}
                  className="h-8 w-20 rounded-lg border border-gray-300 px-2 text-xs font-semibold text-gray-900"
                />
              </label>
              <Button size="sm" onClick={handleSave}>
                OK
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsEditingPrice(false)}
              >
                ✕
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Matriz rápida de variantes: tocar una talla la marca agotada o disponible */}
      {product.variants.length > 0 && (
        <div className="mt-3 border-t border-gray-100 pt-2.5 flex flex-col gap-2">
          {product.variants.map((variant) => (
            <div key={variant.color} className="flex items-center gap-2 flex-wrap">
              <span className="min-w-[68px] text-xs font-medium text-gray-600">
                {variant.color}:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {variant.sizes.map((s) => (
                  <Chip
                    key={`${variant.color}-${s.size}`}
                    size="sm"
                    label={s.size}
                    active={s.available}
                    strikethrough={!s.available}
                    onClick={() =>
                      onToggleSize(product.id, variant.color, s.size)
                    }
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  )
}