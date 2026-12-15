'use client'

import { useState } from 'react'
import { Check, Minus, Plus, Search } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { Chip } from '@/src/components/ui/Chip'
import type { CardVariant } from './card-variants'
import { normalizeCardVariant } from './card-variants'
import type { PublicAddToCart, PublicProduct } from './product.types'
import {
  formatCatalogPrice,
  useProductCardState,
} from './useProductCardState'

export type { PublicAddToCart, PublicAddToCartItem, PublicProduct } from './product.types'

export interface ProductCardProps {
  product: PublicProduct
  cardVariant?: CardVariant
  primaryColor: string
  option1Label: string
  option2Label: string
  /** Etiqueta del precio principal (según el giro de la tienda). */
  retailPriceLabel: string
  /** Etiqueta del precio secundario (según el giro de la tienda). */
  wholesalePriceLabel: string
  trackStock: boolean
  onAddToCart: PublicAddToCart
  /** Abre la vista rápida con la variante activa de esta tarjeta. */
  onOpenDetail?: (product: PublicProduct, color: string, size: string) => void
}

function ProductImage({
  product,
  className,
}: {
  product: PublicProduct
  className: string
}) {
  return (
    <img
      src={product.processedImage || product.originalImage}
      alt={product.name}
      loading="lazy"
      className={className}
    />
  )
}

function ClassicProductCard(props: ProductCardProps) {
  const {
    product,
    primaryColor,
    option1Label,
    option2Label,
    retailPriceLabel,
    wholesalePriceLabel,
  } = props
  const state = useProductCardState(props)
  const {
    selectedColor,
    selectedSize,
    activeVariant,
    selectedUnitPrice,
    hasVariantPriceRange,
    minVariantPrice,
    showWholesalePrice,
    hasAvailableSizes,
    justAdded,
    isSizePurchasable,
    getSizeAvailability,
    handleSelectColor,
    handleSelectSize,
    openDetail,
    handleAdd,
  } = state

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xs">
      {/* Imagen principal (abre la vista rápida) */}
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className="group relative aspect-[4/5] w-full cursor-pointer overflow-hidden bg-gray-100 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900"
      >
        <ProductImage
          product={product}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {product.category && (
          <span className="absolute left-2 top-2 max-w-[calc(100%_-_1rem)] truncate rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-gray-800 backdrop-blur-xs sm:left-2.5 sm:top-2.5 sm:px-2.5 sm:text-[11px]">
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
      <div className="flex flex-1 flex-col justify-between gap-2 p-2.5 sm:gap-3 sm:p-3.5">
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
            <p className="mt-1 line-clamp-1 text-[11px] text-gray-500 sm:line-clamp-2 sm:text-xs">
              {product.description}
            </p>
          )}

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
              <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-1.5 py-0.5 sm:px-2 sm:py-1">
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

        {product.variants.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-gray-100 pt-2 sm:gap-2 sm:pt-2.5">
            <div>
              <span className="text-[10px] font-medium text-gray-500 sm:text-[11px]">
                {option1Label}:{' '}
                <strong className="text-gray-800">{selectedColor}</strong>
              </span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {product.variants.map((variant) => {
                  const anyStock = variant.sizes.some(isSizePurchasable)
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
                <span className="text-[10px] font-medium text-gray-500 sm:text-[11px]">
                  {option2Label}:
                </span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {activeVariant.sizes.map((size) => {
                    const { isSoldOut, isUnavailable, isLowStock } =
                      getSizeAvailability(size)
                    return (
                      <div
                        key={size.size}
                        className="flex flex-col items-center gap-0.5"
                      >
                        <Chip
                          size="sm"
                          label={size.size}
                          active={selectedSize === size.size && !isUnavailable}
                          strikethrough={isUnavailable}
                          onClick={() => {
                            if (!isUnavailable) handleSelectSize(size.size)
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
          disabled={!hasAvailableSizes}
          style={
            hasAvailableSizes && !justAdded
              ? { backgroundColor: primaryColor }
              : undefined
          }
          className={justAdded ? '!bg-emerald-600 !text-white' : ''}
          onClick={() => handleAdd(1)}
        >
          {!hasAvailableSizes ? (
            'Agotado'
          ) : justAdded ? (
            <>
              <Check className="h-4 w-4" aria-hidden />
              <span className="sm:hidden">Agregado</span>
              <span className="hidden sm:inline">Agregado al pedido</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden />
              <span className="sm:hidden">Agregar</span>
              <span className="hidden sm:inline">Agregar al pedido</span>
            </>
          )}
        </Button>
      </div>
    </article>
  )
}

function PremiumProductCard(props: ProductCardProps) {
  const {
    product,
    primaryColor,
    option1Label,
    option2Label,
    retailPriceLabel,
    wholesalePriceLabel,
  } = props
  const state = useProductCardState(props)
  const {
    selectedColor,
    selectedSize,
    activeVariant,
    selectedUnitPrice,
    hasVariantPriceRange,
    minVariantPrice,
    showWholesalePrice,
    hasAvailableSizes,
    justAdded,
    isSizePurchasable,
    getSizeAvailability,
    handleSelectColor,
    handleSelectSize,
    handleAdd,
  } = state
  const [isExpanded, setIsExpanded] = useState(false)
  const [quantity, setQuantity] = useState(1)

  const maxQuantity =
    state.productTracksStock &&
    state.selectedSizeObj &&
    typeof state.selectedSizeObj.stock === 'number'
      ? Math.max(1, state.selectedSizeObj.stock)
      : 99

  const collapsedPrice = hasVariantPriceRange
    ? `Desde ${formatCatalogPrice(minVariantPrice)}`
    : formatCatalogPrice(selectedUnitPrice)

  return (
    <article className="relative aspect-[4/5] min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-2xs">
      {!isExpanded && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          aria-label={`Ver opciones y agregar ${product.name}`}
          className="group relative block h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900"
        >
          <ProductImage
            product={product}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <span className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-extrabold text-gray-900 shadow-lg shadow-black/10 backdrop-blur-sm">
            <span className="truncate">{collapsedPrice}</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white">
              <Plus className="h-3.5 w-3.5" aria-hidden />
            </span>
          </span>
        </button>
      )}

      {isExpanded && (
        <div className="absolute inset-0 z-10 flex flex-col bg-white/90 p-2.5 backdrop-blur-md sm:p-3.5">
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            aria-label="Cerrar detalles del producto"
            className="absolute right-2 top-2 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/90 text-base font-bold leading-none text-gray-700 shadow-sm transition-colors hover:bg-white"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              ×
            </span>
          </button>

          <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5">
            <div className="pr-7">
              <h2 className="line-clamp-2 text-xs font-extrabold leading-snug text-gray-900 sm:text-sm">
                {product.name}
              </h2>
              {product.description && (
                <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-gray-600 sm:text-[11px]">
                  {product.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-extrabold text-gray-900">
                {formatCatalogPrice(selectedUnitPrice)}
              </span>
              <span className="text-[9px] uppercase tracking-wide text-gray-400">
                {retailPriceLabel}
              </span>
              {showWholesalePrice && (
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                  {wholesalePriceLabel} {formatCatalogPrice(product.wholesalePrice)}
                </span>
              )}
            </div>

            {product.variants.length > 0 && (
              <div className="space-y-1.5">
                <div>
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-gray-500">
                    {option1Label}
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {product.variants.map((variant) => {
                      const anyStock = variant.sizes.some(isSizePurchasable)
                      const active = selectedColor === variant.color
                      return (
                        <button
                          key={variant.color}
                          type="button"
                          disabled={!anyStock}
                          onClick={() => handleSelectColor(variant.color)}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            active
                              ? 'border-gray-900 bg-gray-900 text-white'
                              : anyStock
                                ? 'border-gray-300 bg-white/80 text-gray-700 hover:border-gray-500'
                                : 'border-gray-200 bg-gray-100 text-gray-400 line-through'
                          }`}
                        >
                          {variant.color}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {activeVariant && (
                  <div>
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-gray-500">
                      {option2Label}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {activeVariant.sizes.map((size) => {
                        const { isUnavailable } = getSizeAvailability(size)
                        const active = selectedSize === size.size && !isUnavailable
                        return (
                          <button
                            key={size.size}
                            type="button"
                            disabled={isUnavailable}
                            onClick={() => {
                              if (!isUnavailable) {
                                handleSelectSize(size.size)
                                setQuantity(1)
                              }
                            }}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                              active
                                ? 'border-gray-900 bg-gray-900 text-white'
                                : isUnavailable
                                  ? 'border-gray-200 bg-gray-100 text-gray-400 line-through'
                                  : 'border-gray-300 bg-white/80 text-gray-700 hover:border-gray-500'
                            }`}
                          >
                            {size.size}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {hasAvailableSizes && (
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <div className="inline-flex items-center rounded-full border border-gray-200 bg-white/90">
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((current) => Math.max(1, current - 1))
                    }
                    aria-label="Disminuir cantidad"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center text-gray-600"
                  >
                    <Minus className="h-3 w-3" aria-hidden />
                  </button>
                  <span className="min-w-5 text-center text-xs font-bold text-gray-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((current) =>
                        Math.min(maxQuantity, current + 1)
                      )
                    }
                    aria-label="Aumentar cantidad"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center text-gray-600"
                  >
                    <Plus className="h-3 w-3" aria-hidden />
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={!hasAvailableSizes}
              onClick={() => {
                handleAdd(quantity)
                setQuantity(1)
              }}
              style={
                hasAvailableSizes && !justAdded
                  ? { backgroundColor: primaryColor }
                  : undefined
              }
              className={`inline-flex h-8 w-full shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                justAdded ? 'bg-emerald-600' : ''
              }`}
            >
              {!hasAvailableSizes ? (
                'Agotado'
              ) : justAdded ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  Agregado
                </>
              ) : (
                'Agregar al pedido'
              )}
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

function CompactProductCard(props: ProductCardProps) {
  const {
    product,
    primaryColor,
    option1Label,
    option2Label,
    wholesalePriceLabel,
  } = props
  const state = useProductCardState(props)
  const {
    selectedColor,
    selectedSize,
    selectedUnitPrice,
    showWholesalePrice,
    hasAvailableSizes,
    justAdded,
    activeVariant,
    isSizePurchasable,
    getSizeAvailability,
    handleSelectColor,
    handleSelectSize,
    openDetail,
    handleAdd,
  } = state

  return (
    <article className="flex min-w-0 items-center gap-3 rounded-2xl border border-gray-200 bg-white p-2.5 shadow-2xs">
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className="h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900"
      >
        <ProductImage
          product={product}
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
        />
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={openDetail}
          className="line-clamp-2 block w-full cursor-pointer text-left text-[13px] font-bold leading-snug text-gray-900 hover:text-gray-700"
        >
          {product.name}
        </button>

        <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-extrabold text-gray-900">
            {formatCatalogPrice(selectedUnitPrice)}
          </span>
          {showWholesalePrice && (
            <span className="text-[10px] font-bold text-emerald-700">
              {wholesalePriceLabel} {formatCatalogPrice(product.wholesalePrice)}
            </span>
          )}
        </div>

        {product.variants.length > 0 && (
          <div className="mt-1.5 space-y-1">
            <div className="flex flex-wrap gap-1">
              {product.variants.map((variant) => {
                const anyStock = variant.sizes.some(isSizePurchasable)
                const active = selectedColor === variant.color
                return (
                  <button
                    key={variant.color}
                    type="button"
                    disabled={!anyStock}
                    onClick={() => handleSelectColor(variant.color)}
                    aria-label={`${option1Label}: ${variant.color}`}
                    className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                      active
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : anyStock
                          ? 'border-gray-200 bg-white text-gray-600'
                          : 'border-gray-100 bg-gray-100 text-gray-400 line-through'
                    }`}
                  >
                    {variant.color}
                  </button>
                )
              })}
            </div>
            {activeVariant && (
              <div className="flex flex-wrap gap-1">
                {activeVariant.sizes.map((size) => {
                  const { isUnavailable } = getSizeAvailability(size)
                  const active = selectedSize === size.size && !isUnavailable
                  return (
                    <button
                      key={size.size}
                      type="button"
                      disabled={isUnavailable}
                      onClick={() => {
                        if (!isUnavailable) handleSelectSize(size.size)
                      }}
                      aria-label={`${option2Label}: ${size.size}`}
                      className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                        active
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : isUnavailable
                            ? 'border-gray-100 bg-gray-100 text-gray-400 line-through'
                            : 'border-gray-200 bg-white text-gray-600'
                      }`}
                    >
                      {size.size}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!hasAvailableSizes}
        onClick={() => handleAdd(1)}
        aria-label={`Agregar ${product.name} al pedido`}
        style={
          hasAvailableSizes && !justAdded
            ? { backgroundColor: primaryColor }
            : undefined
        }
        className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
          justAdded ? 'bg-emerald-600' : ''
        }`}
      >
        {justAdded ? (
          <Check className="h-4 w-4" aria-hidden />
        ) : (
          <Plus className="h-4 w-4" aria-hidden />
        )}
      </button>
    </article>
  )
}

function EditorialProductCard(props: ProductCardProps) {
  const {
    product,
    primaryColor,
    option1Label,
    option2Label,
    retailPriceLabel,
    wholesalePriceLabel,
  } = props
  const state = useProductCardState(props)
  const {
    selectedColor,
    selectedSize,
    activeVariant,
    selectedUnitPrice,
    hasVariantPriceRange,
    minVariantPrice,
    showWholesalePrice,
    hasAvailableSizes,
    justAdded,
    isSizePurchasable,
    getSizeAvailability,
    handleSelectColor,
    handleSelectSize,
    openDetail,
    handleAdd,
  } = state

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-stone-50/40">
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className="group relative aspect-[16/10] w-full cursor-pointer overflow-hidden bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900"
      >
        <ProductImage
          product={product}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </button>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {product.category && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-500">
            {product.category}
          </p>
        )}

        <h2 className="mt-1 font-serif text-lg font-bold leading-tight text-stone-900 sm:text-xl">
          <button
            type="button"
            onClick={openDetail}
            className="cursor-pointer text-left transition-colors hover:text-stone-700"
          >
            {product.name}
          </button>
        </h2>

        {product.description && (
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-stone-600">
            {product.description}
          </p>
        )}

        {product.variants.length > 0 && (
          <div className="mt-4 space-y-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">
                {option1Label}
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {product.variants.map((variant) => {
                  const anyStock = variant.sizes.some(isSizePurchasable)
                  const active = selectedColor === variant.color
                  return (
                    <button
                      key={variant.color}
                      type="button"
                      disabled={!anyStock}
                      onClick={() => handleSelectColor(variant.color)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : anyStock
                            ? 'border-stone-300 bg-transparent text-stone-700 hover:border-stone-500'
                            : 'border-stone-200 bg-stone-100 text-stone-400 line-through'
                      }`}
                    >
                      {variant.color}
                    </button>
                  )
                })}
              </div>
            </div>

            {activeVariant && (
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">
                  {option2Label}
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeVariant.sizes.map((size) => {
                    const { isUnavailable, isLowStock } =
                      getSizeAvailability(size)
                    const active = selectedSize === size.size && !isUnavailable
                    return (
                      <div key={size.size} className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          disabled={isUnavailable}
                          onClick={() => {
                            if (!isUnavailable) handleSelectSize(size.size)
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : isUnavailable
                                ? 'border-stone-200 bg-stone-100 text-stone-400 line-through'
                                : 'border-stone-300 bg-transparent text-stone-700 hover:border-stone-500'
                          }`}
                        >
                          {size.size}
                        </button>
                        {isLowStock && (
                          <span className="text-[9px] font-semibold text-amber-700">
                            Últimas {size.stock}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-stone-200/80 pt-4">
          <div className="min-w-0">
            <span className="block text-[10px] uppercase tracking-wide text-stone-400">
              {retailPriceLabel}
            </span>
            {hasVariantPriceRange && (
              <span className="block text-[10px] font-semibold text-emerald-700">
                Desde ${minVariantPrice.toLocaleString('es-MX')}
              </span>
            )}
            <span className="text-lg font-bold text-stone-900">
              {formatCatalogPrice(selectedUnitPrice)}
            </span>
            {showWholesalePrice && (
              <span className="ml-2 text-[11px] font-semibold text-emerald-700">
                {wholesalePriceLabel}{' '}
                {formatCatalogPrice(product.wholesalePrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!hasAvailableSizes}
            onClick={() => handleAdd(1)}
            style={
              hasAvailableSizes && !justAdded
                ? { backgroundColor: primaryColor }
                : undefined
            }
            className={`inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-sm ${
              justAdded ? 'bg-emerald-600' : ''
            }`}
          >
            {!hasAvailableSizes ? (
              'Agotado'
            ) : justAdded ? (
              <>
                <Check className="h-4 w-4" aria-hidden />
                Añadido
              </>
            ) : (
              'Añadir'
            )}
          </button>
        </div>
      </div>
    </article>
  )
}

export function ProductCard(props: ProductCardProps) {
  const variant = normalizeCardVariant(props.cardVariant)

  switch (variant) {
    case 'premium':
      return <PremiumProductCard {...props} cardVariant={variant} />
    case 'compact':
      return <CompactProductCard {...props} cardVariant={variant} />
    case 'editorial':
      return <EditorialProductCard {...props} cardVariant={variant} />
    case 'classic':
    default:
      return <ClassicProductCard {...props} cardVariant={variant} />
  }
}

export { ProductCard as PublicProductCard }
