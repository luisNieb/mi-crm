'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { Chip } from '@/src/components/ui/Chip'
import type {
  PublicAddToCart,
  PublicProduct,
} from '@/src/components/shared/PublicProductCard'
import type { SizeVariant } from '@/src/types/catalog'
import { getEffectiveBasePrice } from '@/src/lib/pricing'

interface ProductDetailModalProps {
  product: PublicProduct
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  trackStock: boolean
  primaryColor: string
  /** Variante activa en la tarjeta desde la que se abrió el detalle. */
  initialColor: string
  initialSize: string
  onAddToCart: PublicAddToCart
  onClose: () => void
}

function isSizePurchasable(
  size: SizeVariant,
  trackStock: boolean,
  productTrackStock: boolean
): boolean {
  if (!productTrackStock) return true
  if (!size.available) return false
  if (!trackStock) return true
  if (typeof size.stock !== 'number') return true
  return size.stock > 0
}

function formatPrice(value: number): string {
  return `$${value.toLocaleString('es-MX')}`
}

export function ProductDetailModal({
  product,
  option1Label,
  option2Label,
  retailPriceLabel,
  wholesalePriceLabel,
  trackStock,
  primaryColor,
  initialColor,
  initialSize,
  onAddToCart,
  onClose,
}: ProductDetailModalProps) {
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const productTracksStock = trackStock && product.trackStock
  const canBuySize = (size: SizeVariant) =>
    isSizePurchasable(size, trackStock, product.trackStock)

  const fallbackVariant =
    product.variants.find((variant) =>
      variant.sizes.some((size) => canBuySize(size))
    ) || product.variants[0]

  const initialVariant =
    product.variants.find((variant) => variant.color === initialColor) ||
    fallbackVariant

  const initialColorValue = initialVariant?.color || 'Único'
  const initialSizeValue =
    initialVariant?.sizes.find(
      (size) => size.size === initialSize && canBuySize(size)
    )?.size ||
    initialVariant?.sizes.find((size) => canBuySize(size))?.size ||
    ''

  const [selectedColor, setSelectedColor] = useState(initialColorValue)
  const [selectedSize, setSelectedSize] = useState(initialSizeValue)
  const [justAdded, setJustAdded] = useState(false)

  const activeVariant = product.variants.find(
    (variant) => variant.color === selectedColor
  )
  const selectedSizeObj = activeVariant?.sizes.find(
    (size) => size.size === selectedSize
  )

  const variantPrices = product.variants.flatMap((variant) =>
    variant.sizes.map((size) =>
      getEffectiveBasePrice(product.retailPrice, size.priceOverride)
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

  const hasAvailableSizes = activeVariant
    ? activeVariant.sizes.some((size) => canBuySize(size))
    : product.variants.length === 0

  const imageUrl = product.processedImage || product.originalImage

  // Cierre con Escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Bloquea el scroll del catálogo mientras el detalle está abierto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  // Limpia el temporizador de cierre automático si el modal se desmonta antes
  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    }
  }, [])

  const handleSelectColor = (color: string) => {
    setSelectedColor(color)
    const variant = product.variants.find((v) => v.color === color)
    setSelectedSize(variant?.sizes.find((size) => canBuySize(size))?.size || '')
    setJustAdded(false)
  }

  const handleAdd = () => {
    if (!hasAvailableSizes || justAdded) return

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
      size: selectedSize || 'Única',
      retailPrice: product.retailPrice,
      wholesalePrice: product.wholesalePrice,
      variantPriceOverride: selectedPriceOverride,
      maxStock,
    })

    setJustAdded(true)

    // Igual que en la tarjeta, mostramos confirmación y luego cerramos.
    closeTimerRef.current = setTimeout(() => onClose(), 900)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-title"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Imagen ampliada */}
        <div className="relative shrink-0 bg-gray-100">
          <img
            src={imageUrl}
            alt={product.name}
            className="h-60 w-full object-contain sm:h-80"
          />

          {product.category && (
            <span className="absolute left-3 top-3 max-w-[calc(100%_-_4rem)] truncate rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-gray-800 backdrop-blur-xs">
              {product.category}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle del producto"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-sm font-bold text-gray-800 shadow-sm backdrop-blur-xs transition-colors hover:bg-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <h2
            id="product-detail-title"
            className="text-lg font-extrabold leading-snug text-gray-900 sm:text-xl"
          >
            {product.name}
          </h2>

          {product.description ? (
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-600">
              {product.description}
            </p>
          ) : (
            <p className="mt-2 text-xs italic text-gray-400">
              Sin descripción disponible.
            </p>
          )}

          {/* Precios */}
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                {retailPriceLabel}
              </span>
              {hasVariantPriceRange && (
                <span className="block text-[10px] font-semibold text-emerald-600">
                  Desde {formatPrice(minVariantPrice)}
                </span>
              )}
              <span className="text-xl font-extrabold text-gray-900">
                {formatPrice(selectedUnitPrice)}
              </span>
            </div>

            {product.wholesalePrice > 0 && (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-1.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  {wholesalePriceLabel}
                </span>
                <span className="text-base font-extrabold text-emerald-700">
                  {formatPrice(product.wholesalePrice)}
                </span>
              </div>
            )}
          </div>

          {/* Selectores de variantes */}
          {product.variants.length > 0 && (
            <div className="mt-4 flex flex-col gap-4 border-t border-gray-100 pt-4">
              <div>
                <span className="text-[11px] font-medium text-gray-500">
                  {option1Label}:{' '}
                  <strong className="text-gray-800">{selectedColor}</strong>
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {product.variants.map((variant) => {
                    const anyStock = variant.sizes.some((size) =>
                      canBuySize(size)
                    )

                    return (
                      <Chip
                        key={variant.color}
                        size="sm"
                        label={variant.color}
                        active={selectedColor === variant.color}
                        strikethrough={!anyStock}
                        onClick={() => handleSelectColor(variant.color)}
                      />
                    )
                  })}
                </div>
              </div>

              {activeVariant && (
                <div>
                  <span className="text-[11px] font-medium text-gray-500">
                    {option2Label}:
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {activeVariant.sizes.map((size) => {
                      const isSoldOut =
                        productTracksStock &&
                        typeof size.stock === 'number' &&
                        size.stock <= 0
                      const isUnavailable = product.trackStock
                        ? !size.available || isSoldOut
                        : false
                      const isLowStock =
                        !isUnavailable &&
                        productTracksStock &&
                        typeof size.stock === 'number' &&
                        size.stock > 0 &&
                        size.stock <= 3

                      return (
                        <div
                          key={size.size}
                          className="flex flex-col items-center gap-0.5"
                        >
                          <Chip
                            size="sm"
                            label={size.size}
                            active={
                              selectedSize === size.size && !isUnavailable
                            }
                            strikethrough={isUnavailable}
                            onClick={() => {
                              if (!isUnavailable) {
                                setSelectedSize(size.size)
                                setJustAdded(false)
                              }
                            }}
                          />
                          {isSoldOut ? (
                            <span className="text-[10px] font-medium text-gray-400">
                              Agotado
                            </span>
                          ) : isLowStock ? (
                            <span className="text-[10px] font-semibold text-amber-600">
                              ¡Últimas {size.stock}!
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
            className={`mt-5 ${justAdded ? '!bg-emerald-600 !text-white' : ''}`}
            style={
              hasAvailableSizes && !justAdded
                ? { backgroundColor: primaryColor }
                : undefined
            }
            disabled={!hasAvailableSizes}
            onClick={handleAdd}
          >
            {!hasAvailableSizes
              ? 'Agotado'
              : justAdded
                ? '✓ Agregado al pedido'
                : '+ Agregar al pedido'}
          </Button>
        </div>
      </div>
    </div>
  )
}
