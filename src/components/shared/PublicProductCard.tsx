'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'

import { Chip } from '@/src/components/ui/Chip'
import { Button } from '@/src/components/ui/Button'
import { ColorVariant } from '@/src/types/catalog'
import { getEffectiveBasePrice } from '@/src/lib/pricing'

export interface PublicProduct {
  id: string
  name: string
  description: string | null
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string
  originalImage?: string
  trackStock: boolean
  variants: ColorVariant[]
}

export interface PublicAddToCartItem {
  productId: string
  productName: string
  color: string
  size: string
  retailPrice: number
  wholesalePrice: number
  variantPriceOverride?: number | null
  maxStock?: number
}

export type PublicAddToCart = (item: PublicAddToCartItem) => void

interface PublicProductCardProps {
  product: PublicProduct
  primaryColor: string
  option1Label: string
  option2Label: string
  /** Etiqueta del precio principal (segun el giro de la tienda). */
  retailPriceLabel: string
  /** Etiqueta del precio secundario (segun el giro de la tienda). */
  wholesalePriceLabel: string
  trackStock: boolean
  onAddToCart: PublicAddToCart
  /** Abre la vista rápida con la variante activa de esta tarjeta. */
  onOpenDetail?: (product: PublicProduct, color: string, size: string) => void
}

export function PublicProductCard({
  product,
  primaryColor,
  option1Label,
  option2Label,
  retailPriceLabel,
  wholesalePriceLabel,
  trackStock,
  onAddToCart,
  onOpenDetail,
}: PublicProductCardProps) {
  const productTracksStock = trackStock && product.trackStock

  // Un producto preparado sin control de stock nunca se marca agotado.
  // Con control activo, una talla requiere available y piezas (o no reportar stock).
  const isSizePurchasable = (size: { available: boolean; stock?: number }) => {
    if (!product.trackStock) return true
    if (!size.available) return false
    if (!trackStock) return true
    if (typeof size.stock !== 'number') return true
    return size.stock > 0
  }

  const firstAvailableVariant =
    product.variants.find((v) => v.sizes.some(isSizePurchasable)) ||
    product.variants[0]

  const [selectedColor, setSelectedColor] = useState<string>(
    firstAvailableVariant?.color || 'Único'
  )

  const activeVariant = product.variants.find((v) => v.color === selectedColor)
  const firstAvailableSize = activeVariant?.sizes.find(isSizePurchasable)?.size || ''

  const [selectedSize, setSelectedSize] = useState<string>(firstAvailableSize)
  const [justAdded, setJustAdded] = useState(false)

  const selectedSizeObj = activeVariant?.sizes.find((s) => s.size === selectedSize)
  const variantPrices = product.variants.flatMap((variant) =>
    variant.sizes.map((sizeObj) =>
      getEffectiveBasePrice(product.retailPrice, sizeObj.priceOverride)
    )
  )
  const hasVariantPriceRange =
    variantPrices.length > 0 &&
    new Set(variantPrices.map((price) => price.toFixed(2))).size > 1
  const minVariantPrice =
    variantPrices.length > 0
      ? Math.min(...variantPrices)
      : product.retailPrice
  const selectedPriceOverride =
    selectedSizeObj &&
    typeof selectedSizeObj.priceOverride === 'number' &&
    selectedSizeObj.priceOverride > 0
      ? selectedSizeObj.priceOverride
      : null
  const selectedUnitPrice = getEffectiveBasePrice(
    product.retailPrice,
    selectedPriceOverride
  )

  const handleSelectColor = (color: string) => {
    setSelectedColor(color)
    const variant = product.variants.find((v) => v.color === color)
    const nextSize = variant?.sizes.find(isSizePurchasable)?.size || ''
    setSelectedSize(nextSize)
  }

  const hasAvailableSizes =
    activeVariant?.sizes.some(isSizePurchasable) ?? product.variants.length === 0

  // El precio secundario solo se muestra cuando aporta información real:
  // debe existir (> 0) y ser distinto del precio principal.
  const showWholesalePrice =
    product.wholesalePrice > 0 &&
    product.wholesalePrice !== product.retailPrice

  const openDetail = () => {
    onOpenDetail?.(product, selectedColor, selectedSize)
  }

  const handleAdd = () => {
    if (!hasAvailableSizes) return
    const sizeToUse = selectedSize || 'Única'

    const maxStock =
      productTracksStock &&
      selectedSizeObj &&
      typeof selectedSizeObj.stock === 'number'
        ? selectedSizeObj.stock
        : undefined

    onAddToCart({
      productId: product.id,
      productName: product.name,
      color: selectedColor,
      size: sizeToUse,
      retailPrice: product.retailPrice,
      wholesalePrice: product.wholesalePrice,
      variantPriceOverride: selectedPriceOverride,
      maxStock,
    })

    setJustAdded(true)
    setTimeout(() => setJustAdded(false), 900)
  }

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xs">
      {/* Imagen principal (abre la vista rápida) */}
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className="group relative aspect-[4/5] w-full cursor-pointer overflow-hidden bg-gray-100 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900"
      >
        <img
          src={product.processedImage || product.originalImage}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {product.category && (
          <span className="absolute top-2 left-2 max-w-[calc(100%_-_1rem)] truncate rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-gray-800 backdrop-blur-xs sm:top-2.5 sm:left-2.5 sm:px-2.5 sm:text-[11px]">
            {product.category}
          </span>
        )}
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[10px] font-semibold text-white shadow-sm backdrop-blur-xs transition-colors group-hover:bg-black/80 sm:bottom-2.5 sm:right-2.5">
          <Search className="h-3 w-3" aria-hidden="true" />
          <span className="hidden sm:inline">Ver detalle</span>
          <span className="sr-only sm:hidden">Ver detalle</span>
        </span>
      </button>

      {/* Información y selectores */}
      <div className="flex flex-1 flex-col justify-between p-2.5 gap-2 sm:p-3.5 sm:gap-3">
        <div>
          <h2 className="text-[13px] font-bold leading-snug text-gray-900 sm:text-sm">
            <button
              type="button"
              onClick={openDetail}
              className="line-clamp-2 block w-full cursor-pointer text-left hover:text-gray-700"
            >
              {product.name}
            </button>
          </h2>
          {product.description && (
            <p className="mt-1 text-[11px] text-gray-500 line-clamp-1 sm:text-xs sm:line-clamp-2">
              {product.description}
            </p>
          )}

          {/* Precio principal y, si aplica, precio secundario */}
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:mt-2.5 sm:gap-2.5">
            <div>
              <span className="block text-[9px] uppercase tracking-wide text-gray-400 sm:text-[10px]">
                {retailPriceLabel}
              </span>
              {hasVariantPriceRange && (
                <span className="block text-[9px] font-semibold text-emerald-600 sm:text-[10px]">
                  Desde ${minVariantPrice.toLocaleString('es-MX')}
                </span>
              )}
              <span className="text-sm font-bold text-gray-900 sm:text-base">
                ${selectedUnitPrice.toLocaleString('es-MX')}
              </span>
            </div>

            {showWholesalePrice && (
              <div className="rounded-lg bg-emerald-50 px-1.5 py-0.5 border border-emerald-100 sm:px-2 sm:py-1">
                <span className="block text-[9px] font-semibold uppercase tracking-wide text-emerald-700 sm:text-[10px]">
                  {wholesalePriceLabel}
                </span>
                <span className="text-xs font-extrabold text-emerald-700 sm:text-sm">
                  ${product.wholesalePrice.toLocaleString('es-MX')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Selector de Color / Opción 1 */}
        {product.variants.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-gray-100 pt-2 sm:gap-2 sm:pt-2.5">
            <div>
              <span className="text-[10px] font-medium text-gray-500 sm:text-[11px]">
                {option1Label}: <strong className="text-gray-800">{selectedColor}</strong>
              </span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {product.variants.map((v) => {
                  const anyStock = v.sizes.some(isSizePurchasable)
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
                <span className="text-[10px] font-medium text-gray-500 sm:text-[11px]">
                  {option2Label}:
                </span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {activeVariant.sizes.map((s) => {
                    const isSoldOut =
                      productTracksStock &&
                      typeof s.stock === 'number' &&
                      s.stock <= 0
                    const isUnavailable = product.trackStock
                      ? !s.available || isSoldOut
                      : false
                    const isLowStock =
                      !isUnavailable &&
                      productTracksStock &&
                      typeof s.stock === 'number' &&
                      s.stock > 0 &&
                      s.stock <= 3

                    return (
                      <div
                        key={s.size}
                        className="flex flex-col items-center gap-0.5"
                      >
                        <Chip
                          size="sm"
                          label={s.size}
                          active={selectedSize === s.size && !isUnavailable}
                          strikethrough={isUnavailable}
                          onClick={() => {
                            if (!isUnavailable) setSelectedSize(s.size)
                          }}
                        />
                        {isSoldOut ? (
                          <span className="text-[10px] font-medium text-gray-400">
                            Agotado
                          </span>
                        ) : isLowStock ? (
                          <span className="text-[10px] font-semibold text-amber-600">
                            ¡Últimas {s.stock}!
                          </span>
                        ) : null}
                      </div>
                    )
                  })}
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
          {!hasAvailableSizes ? (
            'Agotado'
          ) : justAdded ? (
            <>
              ✓ <span className="sm:hidden">Agregado</span>
              <span className="hidden sm:inline">Agregado al pedido</span>
            </>
          ) : (
            <>
              + <span className="sm:hidden">Agregar</span>
              <span className="hidden sm:inline">Agregar al pedido</span>
            </>
          )}
        </Button>
      </div>
    </article>
  )
}