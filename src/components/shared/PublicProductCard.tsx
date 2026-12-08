'use client'

import { useState } from 'react'

import { Chip } from '@/src/components/ui/Chip'
import { Button } from '@/src/components/ui/Button'
import { ColorVariant } from '@/src/types/catalog'

export interface PublicProduct {
  id: string
  name: string
  description: string | null
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string
  variants: ColorVariant[]
}

interface PublicProductCardProps {
  product: PublicProduct
  primaryColor: string
  option1Label: string
  option2Label: string
  onAddToCart: (item: {
    productId: string
    productName: string
    color: string
    size: string
    retailPrice: number
    wholesalePrice: number
  }) => void
}

export function PublicProductCard({
  product,
  primaryColor,
  option1Label,
  option2Label,
  onAddToCart,
}: PublicProductCardProps) {
  const firstAvailableVariant =
    product.variants.find((v) => v.sizes.some((s) => s.available)) ||
    product.variants[0]

  const [selectedColor, setSelectedColor] = useState<string>(
    firstAvailableVariant?.color || 'Único'
  )

  const activeVariant = product.variants.find((v) => v.color === selectedColor)
  const firstAvailableSize = activeVariant?.sizes.find((s) => s.available)?.size || ''

  const [selectedSize, setSelectedSize] = useState<string>(firstAvailableSize)
  const [justAdded, setJustAdded] = useState(false)

  const handleSelectColor = (color: string) => {
    setSelectedColor(color)
    const variant = product.variants.find((v) => v.color === color)
    const nextSize = variant?.sizes.find((s) => s.available)?.size || ''
    setSelectedSize(nextSize)
  }

  const hasAvailableSizes =
    activeVariant?.sizes.some((s) => s.available) ?? product.variants.length === 0

  const handleAdd = () => {
    if (!hasAvailableSizes) return
    const sizeToUse = selectedSize || 'Única'

    onAddToCart({
      productId: product.id,
      productName: product.name,
      color: selectedColor,
      size: sizeToUse,
      retailPrice: product.retailPrice,
      wholesalePrice: product.wholesalePrice,
    })

    setJustAdded(true)
    setTimeout(() => setJustAdded(false), 900)
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xs">
      {/* Imagen principal */}
      <div className="relative aspect-[4/5] w-full bg-gray-100 overflow-hidden">
        <img
          src={product.processedImage}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover"
        />
        {product.category && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-gray-800 backdrop-blur-xs">
            {product.category}
          </span>
        )}
      </div>

      {/* Información y selectores */}
      <div className="flex flex-1 flex-col justify-between p-3.5 gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 line-clamp-2">
            {product.name}
          </h2>
          {product.description && (
            <p className="mt-1 text-xs text-gray-500 line-clamp-2">
              {product.description}
            </p>
          )}

          {/* Precios Menudeo y Mayoreo */}
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <div>
              <span className="block text-[10px] uppercase tracking-wide text-gray-400">
                Menudeo
              </span>
              <span className="text-base font-bold text-gray-900">
                ${product.retailPrice.toLocaleString('es-MX')}
              </span>
            </div>

            <div className="rounded-lg bg-emerald-50 px-2 py-1 border border-emerald-100">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                Mayoreo
              </span>
              <span className="text-sm font-extrabold text-emerald-700">
                ${product.wholesalePrice.toLocaleString('es-MX')}
              </span>
            </div>
          </div>
        </div>

        {/* Selector de Color / Opción 1 */}
        {product.variants.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-gray-100 pt-2.5">
            <div>
              <span className="text-[11px] font-medium text-gray-500">
                {option1Label}: <strong className="text-gray-800">{selectedColor}</strong>
              </span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {product.variants.map((v) => {
                  const anyStock = v.sizes.some((s) => s.available)
                  return (
                    <Chip
                      key={v.color}
                      size="sm"
                      label={v.color}
                      active={selectedColor === v.color}
                      strikethrough={!anyStock}
                      onClick={() => handleSelectColor(v.color)}
                    />
                  )
                })}
              </div>
            </div>

            {/* Selector de Talla / Opción 2 */}
            {activeVariant && (
              <div>
                <span className="text-[11px] font-medium text-gray-500">
                  {option2Label}:
                </span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {activeVariant.sizes.map((s) => (
                    <Chip
                      key={s.size}
                      size="sm"
                      label={s.size}
                      active={selectedSize === s.size && s.available}
                      strikethrough={!s.available}
                      onClick={() => {
                        if (s.available) setSelectedSize(s.size)
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <Button
          type="button"
          fullWidth
          size="md"
          disabled={!hasAvailableSizes}
          style={
            hasAvailableSizes && !justAdded
              ? { backgroundColor: primaryColor }
              : undefined
          }
          className={justAdded ? '!bg-emerald-600 !text-white' : ''}
          onClick={handleAdd}
        >
          {!hasAvailableSizes
            ? 'Agotado'
            : justAdded
            ? '✓ Agregado al pedido'
            : '+ Agregar al pedido'}
        </Button>
      </div>
    </article>
  )
}