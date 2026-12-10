'use client'

import { useState } from 'react'
import { ParsedProduct } from '@/src/types/catalog'
import { colorNameToHex, ensureHex } from '@/src/lib/color-hex'
import { Input } from '@/src/components/ui/Input'
import { Button } from '@/src/components/ui/Button'
import { Chip } from '@/src/components/ui/Chip'
import { getStoreLabels, StoreLabelInfo } from '@/src/lib/store-labels'

interface ProductDraftEditorProps {
  imageUrl: string
  draft: ParsedProduct
  isSaving: boolean
  trackStock: boolean
  storeInfo?: StoreLabelInfo | null
  onChange: (updated: ParsedProduct) => void
  onBack: () => void
  onPublish: () => void
}

export function ProductDraftEditor({
  imageUrl,
  draft,
  isSaving,
  trackStock,
  storeInfo,
  onChange,
  onBack,
  onPublish,
}: ProductDraftEditorProps) {
  const { opt1, opt2, retailLabel, wholesaleLabel, isFood, itemSingular } =
    getStoreLabels(storeInfo)

  const suggestedSizes = (() => {
    const label = opt2.toLowerCase()
    if (label.includes('número') || label.includes('numero')) return '22, 23, 24'
    if (label.includes('medida') || label.includes('largo')) return '45 cm, 50 cm'
    if (label.includes('tamaño') || label.includes('tamano')) {
      return 'Chico, Mediano, Grande'
    }
    if (isFood) return '12 oz, 16 oz'
    return 'S, M, L'
  })()

  const [newColor, setNewColor] = useState('')
  const [newSizes, setNewSizes] = useState(suggestedSizes)

  const handleAddVariant = () => {
    const cleanColor = newColor.trim()
    if (!cleanColor) return

    const buildSize = (size: string) =>
      trackStock
        ? { size, available: true, stock: 1 }
        : { size, available: true }

    const parsedSizes = newSizes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(buildSize)

    onChange({
      ...draft,
      variants: [
        ...draft.variants,
        {
          color: cleanColor,
          hex: colorNameToHex(cleanColor),
          sizes:
            parsedSizes.length > 0 ? parsedSizes : [buildSize('Unitalla')],
        },
      ],
    })
    setNewColor('')
  }

  const handleUpdateVariantHex = (color: string, hex: string) => {
    onChange({
      ...draft,
      variants: draft.variants.map((v) => (v.color === color ? { ...v, hex } : v)),
    })
  }

  const handleRemoveVariant = (colorToRemove: string) => {
    onChange({
      ...draft,
      variants: draft.variants.filter((v) => v.color !== colorToRemove),
    })
  }
  

  const handleUpdateSizeStock = (
    variantIndex: number,
    sizeIndex: number,
    qty: number
  ) => {
    onChange({
      ...draft,
      variants: draft.variants.map((variant, vIndex) => {
        if (vIndex !== variantIndex) return variant

        return {
          ...variant,
          sizes: variant.sizes.map((sizeObj, sIndex) => {
            if (sIndex !== sizeIndex) return sizeObj

            return {
              ...sizeObj,
              stock: qty,
              available: qty > 0,
            }
          }),
        }
      }),
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
        <img
          src={imageUrl}
          alt={draft.name}
          className="h-16 w-16 rounded-xl object-cover bg-white border border-emerald-100"
        />
        <div className="min-w-0 flex-1">
          <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
            ✨ Borrador generado por IA
          </span>
          <p className="text-xs text-emerald-700 mt-0.5">
            Revisa que los precios, {opt1.toLowerCase()} y {opt2.toLowerCase()}{' '}
            estén correctos antes de publicar.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-4">
        <Input
          label={`Nombre del ${itemSingular}`}
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={`Precio ${retailLabel} ($)`}
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.retailPrice}
            onChange={(e) =>
              onChange({ ...draft, retailPrice: Number(e.target.value) || 0 })
            }
          />
          <Input
            label={`Precio ${wholesaleLabel} ($)`}
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.wholesalePrice}
            onChange={(e) =>
              onChange({ ...draft, wholesalePrice: Number(e.target.value) || 0 })
            }
          />
        </div>

        <p className="text-[11px] text-gray-500">
          Puedes dejar el precio {wholesaleLabel.toLowerCase()} en 0 si tu giro
          no maneja tarifa por volumen (por ejemplo, alimentos o cafetería).
        </p>

        <Input
          label="Categoría"
          value={draft.category || ''}
          onChange={(e) => onChange({ ...draft, category: e.target.value })}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Descripción</label>
          <textarea
            rows={2}
            value={draft.description || ''}
            onChange={(e) => onChange({ ...draft, description: e.target.value })}
            className="w-full rounded-xl border border-gray-300 p-3 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
          />
        </div>

        {/* Variantes extraídas */}
        <div className="flex flex-col gap-2.5 border-t border-gray-100 pt-3">
          <span className="text-sm font-medium text-gray-700">
            {opt1} y {opt2} detectados
          </span>

          {draft.variants.map((variant, variantIndex) => (
            <div
              key={variant.color}
              className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 p-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <label
                  className="relative mr-0.5 h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded-full border border-gray-300"
                  title="Cambiar color"
                >
                  <input
                    type="color"
                    value={ensureHex(variant.hex, variant.color)}
                    onChange={(e) => handleUpdateVariantHex(variant.color, e.target.value)}
                    aria-label={`${opt1} ${variant.color}`}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                  <span
                    className="block h-full w-full"
                    style={{ backgroundColor: ensureHex(variant.hex, variant.color) }}
                  />
                </label>
                <span className="text-xs font-bold text-gray-900 mr-1">
                  {variant.color}:
                </span>
                {variant.sizes.map((sizeObj, sizeIndex) => (
                  <div key={sizeObj.size} className="flex items-center gap-1">
                    <Chip
                      size="sm"
                      label={sizeObj.size}
                      active={sizeObj.available}
                    />
                    {trackStock && (
                      <input
                        type="number"
                        min={0}
                        value={sizeObj.stock ?? 0}
                        onChange={(e) => {
                          const qty = Math.max(
                            0,
                            parseInt(e.target.value || '0', 10) || 0
                          )
                          handleUpdateSizeStock(variantIndex, sizeIndex, qty)
                        }}
                        className="w-14 rounded-lg border border-gray-300 bg-white px-2 py-1 text-center text-xs font-semibold text-gray-900"
                        aria-label={`Existencias ${opt2.toLowerCase()} ${sizeObj.size}`}
                      />
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleRemoveVariant(variant.color)}
                className="text-xs text-red-600 hover:underline px-1 cursor-pointer"
              >
                Quitar
              </button>
            </div>
          ))}

          {/* Agregar opción adicional rápida */}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              placeholder={`${opt1} (ej. ${isFood ? 'Fresa' : 'Rojo'})`}
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              className="h-9 flex-1 rounded-lg border text-gray-600 border-gray-300 px-2.5 text-xs"
            />
            <input
              type="text"
              placeholder={`${opt2} (${suggestedSizes})`}
              value={newSizes}
              onChange={(e) => setNewSizes(e.target.value)}
              className="h-9 w-28 rounded-lg border text-gray-600  border-gray-300 px-2.5 text-xs"
            />
            <Button type="button" size="sm" variant="secondary" onClick={handleAddVariant}>
              + {opt1}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex gap-2.5">
        <Button type="button" variant="outline" onClick={onBack} disabled={isSaving}>
          ← Atrás
        </Button>
        <Button
          type="button"
          fullWidth
          size="lg"
          isLoading={isSaving}
          onClick={onPublish}
        >
          Publicar en mi catálogo
        </Button>
      </div>
    </div>
  )
}