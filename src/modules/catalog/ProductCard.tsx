'use client'

import { useState } from 'react'
import { Check, Minus, Plus, Search } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { Chip } from '@/src/components/ui/Chip'
import type { CardVariant } from './card-variants'
import { normalizeCardVariant } from './card-variants'
import {
  getSurfaceThemeClasses,
  type SurfaceTheme,
} from './brand-theme'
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
  surfaceTheme?: SurfaceTheme
  onAddToCart: PublicAddToCart
  /** Abre la vista rápida con la variante activa de esta tarjeta. */
  onOpenDetail?: (product: PublicProduct, color: string, size: string) => void
}

function getBrandActionStyle(primaryColor: string) {
  return {
    backgroundColor: `var(--brand-primary, ${primaryColor})`,
    color: 'var(--brand-primary-fg, #ffffff)',
  }
}

function ProductImage({
  product,
  className,
}: {
  product: PublicProduct
  className: string
}) {
  const imageUrl = product.processedImage || product.originalImage

  if (!imageUrl) {
    const monogram = product.name.trim().charAt(0).toUpperCase() || '?'
    return (
      <div
        aria-hidden="true"
        className={`flex items-center justify-center bg-gradient-to-br from-stone-100 via-stone-50 to-stone-200 text-3xl font-black text-stone-400 ${className}`}
      >
        {monogram}
      </div>
    )
  }

  return (
    <img
      src={imageUrl}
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
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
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
    <article
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border shadow-2xs ${theme.card}`}
    >
      {/* Imagen principal (abre la vista rápida) */}
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className={`group relative aspect-[4/5] w-full cursor-pointer overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900 ${theme.imageBg}`}
      >
        <ProductImage
          product={product}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {product.category && (
          <span
            className={`absolute left-2 top-2 max-w-[calc(100%_-_1rem)] truncate rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs sm:left-2.5 sm:top-2.5 sm:px-2.5 sm:text-[11px] ${
              theme.isDark
                ? 'bg-slate-900/90 text-slate-100'
                : 'bg-white/90 text-gray-800'
            }`}
          >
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
          <h2 className={`text-[13px] font-bold leading-snug sm:text-sm ${theme.heading}`}>
            <button
              type="button"
              onClick={openDetail}
              className={`line-clamp-2 block w-full cursor-pointer text-left ${
                theme.isDark ? 'hover:text-slate-300' : 'hover:text-gray-700'
              }`}
            >
              {product.name}
            </button>
          </h2>
          {product.description && (
            <p className={`mt-1 line-clamp-1 text-[11px] sm:line-clamp-2 sm:text-xs ${theme.muted}`}>
              {product.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:mt-2.5 sm:gap-2.5">
            <div>
              <span className={`block text-[9px] uppercase tracking-wide sm:text-[10px] ${theme.faint}`}>
                {retailPriceLabel}
              </span>
              {hasVariantPriceRange && (
                <span className={`block text-[9px] font-semibold sm:text-[10px] ${theme.isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                  Desde ${minVariantPrice.toLocaleString('es-MX')}
                </span>
              )}
              <span className={`text-sm font-bold sm:text-base ${theme.heading}`}>
                ${selectedUnitPrice.toLocaleString('es-MX')}
              </span>
            </div>

            {showWholesalePrice && (
              <div
                className={`rounded-lg border px-1.5 py-0.5 sm:px-2 sm:py-1 ${
                  theme.isDark
                    ? 'border-emerald-700/50 bg-emerald-950/50'
                    : 'border-emerald-100 bg-emerald-50'
                }`}
              >
                <span className={`block text-[9px] font-semibold uppercase tracking-wide sm:text-[10px] ${theme.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  {wholesalePriceLabel}
                </span>
                <span className={`text-xs font-extrabold sm:text-sm ${theme.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  ${product.wholesalePrice.toLocaleString('es-MX')}
                </span>
              </div>
            )}
          </div>
        </div>

        {product.variants.length > 0 && (
          <div className={`flex flex-col gap-1.5 border-t pt-2 sm:gap-2 sm:pt-2.5 ${theme.border}`}>
            <div>
              <span className={`text-[10px] font-medium sm:text-[11px] ${theme.muted}`}>
                {option1Label}:{' '}
                <strong className={theme.heading}>{selectedColor}</strong>
              </span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {product.variants.map((variant) => {
                  const anyStock = variant.sizes.some(isSizePurchasable)
                  return (
                    <Chip
                      key={variant.color}
                      size="sm"
                      theme={theme.isDark ? 'dark' : 'light'}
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
                <span className={`text-[10px] font-medium sm:text-[11px] ${theme.muted}`}>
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
                          theme={theme.isDark ? 'dark' : 'light'}
                          label={size.size}
                          active={selectedSize === size.size && !isUnavailable}
                          strikethrough={isUnavailable}
                          onClick={() => {
                            if (!isUnavailable) handleSelectSize(size.size)
                          }}
                        />
                        {isSoldOut ? (
                          <span className={`text-[10px] font-medium ${theme.faint}`}>
                            Agotado
                          </span>
                        ) : isLowStock ? (
                          <span className={`text-[10px] font-semibold ${theme.isDark ? 'text-amber-400' : 'text-amber-600'}`}>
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
              ? getBrandActionStyle(primaryColor)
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
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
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
    <article
      className={`relative aspect-[4/5] min-w-0 overflow-hidden rounded-2xl border shadow-2xs ${
        theme.isDark
          ? 'border-slate-700 bg-slate-800'
          : 'border-gray-200 bg-gray-100'
      }`}
    >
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
          <span
            className={`absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold shadow-lg shadow-black/10 backdrop-blur-sm ${
              theme.isDark
                ? 'border border-slate-700 bg-slate-900/95 text-slate-50'
                : 'bg-white/95 text-gray-900'
            }`}
          >
            <span className="truncate">{collapsedPrice}</span>
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                theme.isDark
                  ? 'bg-slate-100 text-slate-900'
                  : 'bg-gray-900 text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
            </span>
          </span>
        </button>
      )}

      {isExpanded && (
        <div
          className={`absolute inset-0 z-10 flex flex-col p-2.5 backdrop-blur-md sm:p-3.5 ${
            theme.isDark ? 'bg-slate-900/95' : 'bg-white/90'
          }`}
        >
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            aria-label="Cerrar detalles del producto"
            className={`absolute right-2 top-2 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-base font-bold leading-none shadow-sm transition-colors ${
              theme.isDark
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-white/90 text-gray-700 hover:bg-white'
            }`}
          >
            <span aria-hidden="true" className="text-lg leading-none">
              ×
            </span>
          </button>

          <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5">
            <div className="pr-7">
              <h2 className={`line-clamp-2 text-xs font-extrabold leading-snug sm:text-sm ${theme.heading}`}>
                {product.name}
              </h2>
              {product.description && (
                <p className={`mt-1 line-clamp-2 text-[10px] leading-snug sm:text-[11px] ${theme.body}`}>
                  {product.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className={`text-sm font-extrabold ${theme.heading}`}>
                {formatCatalogPrice(selectedUnitPrice)}
              </span>
              <span className={`text-[9px] uppercase tracking-wide ${theme.faint}`}>
                {retailPriceLabel}
              </span>
              {showWholesalePrice && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
                    theme.isDark
                      ? 'bg-emerald-950/60 text-emerald-300'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {wholesalePriceLabel} {formatCatalogPrice(product.wholesalePrice)}
                </span>
              )}
            </div>

            {product.variants.length > 0 && (
              <div className="space-y-1.5">
                <div>
                  <span className={`text-[9px] font-semibold uppercase tracking-wide ${theme.muted}`}>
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
                          style={active ? getBrandActionStyle(primaryColor) : undefined}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            active
                              ? 'border-transparent'
                              : anyStock
                                ? theme.isDark
                                  ? 'border-slate-600 bg-slate-800/80 text-slate-200 hover:border-slate-400'
                                  : 'border-gray-300 bg-white/80 text-gray-700 hover:border-gray-500'
                                : theme.isDark
                                  ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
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
                    <span className={`text-[9px] font-semibold uppercase tracking-wide ${theme.muted}`}>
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
                            style={active ? getBrandActionStyle(primaryColor) : undefined}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                              active
                                ? 'border-transparent'
                                : isUnavailable
                                  ? theme.isDark
                                    ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                                    : 'border-gray-200 bg-gray-100 text-gray-400 line-through'
                                  : theme.isDark
                                    ? 'border-slate-600 bg-slate-800/80 text-slate-200 hover:border-slate-400'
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
                <div
                  className={`inline-flex items-center rounded-full border ${
                    theme.isDark
                      ? 'border-slate-700 bg-slate-800/90'
                      : 'border-gray-200 bg-white/90'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((current) => Math.max(1, current - 1))
                    }
                    aria-label="Disminuir cantidad"
                    className={`flex h-7 w-7 cursor-pointer items-center justify-center ${theme.body}`}
                  >
                    <Minus className="h-3 w-3" aria-hidden />
                  </button>
                  <span className={`min-w-5 text-center text-xs font-bold ${theme.heading}`}>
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
                    className={`flex h-7 w-7 cursor-pointer items-center justify-center ${theme.body}`}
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
                  ? getBrandActionStyle(primaryColor)
                  : undefined
              }
              className={`inline-flex h-8 w-full shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                justAdded ? 'bg-emerald-600 text-white' : ''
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
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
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
    <article
      className={`flex min-w-0 items-center gap-3 rounded-2xl border p-2.5 shadow-2xs ${theme.card}`}
    >
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className={`h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 ${theme.imageBg}`}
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
          className={`line-clamp-2 block w-full cursor-pointer text-left text-[13px] font-bold leading-snug ${
            theme.isDark
              ? 'text-slate-50 hover:text-slate-300'
              : 'text-gray-900 hover:text-gray-700'
          }`}
        >
          {product.name}
        </button>

        <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className={`text-sm font-extrabold ${theme.heading}`}>
            {formatCatalogPrice(selectedUnitPrice)}
          </span>
          {showWholesalePrice && (
            <span
              className={`text-[10px] font-bold ${
                theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            >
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
                    style={active ? getBrandActionStyle(primaryColor) : undefined}
                    className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                      active
                        ? 'border-transparent'
                        : anyStock
                          ? theme.isDark
                            ? 'border-slate-600 bg-slate-800 text-slate-200'
                            : 'border-gray-200 bg-white text-gray-600'
                          : theme.isDark
                            ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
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
                      style={active ? getBrandActionStyle(primaryColor) : undefined}
                      className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                        active
                          ? 'border-transparent'
                          : isUnavailable
                            ? theme.isDark
                              ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                              : 'border-gray-100 bg-gray-100 text-gray-400 line-through'
                            : theme.isDark
                              ? 'border-slate-600 bg-slate-800 text-slate-200'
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
            ? getBrandActionStyle(primaryColor)
            : undefined
        }
        className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
          justAdded ? 'bg-emerald-600 text-white' : ''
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
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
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
    <article
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border ${
        theme.isDark
          ? 'border-slate-700/80 bg-slate-900'
          : 'border-stone-200/80 bg-stone-50'
      }`}
    >
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className={`group relative aspect-[16/10] w-full cursor-pointer overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stone-900 ${theme.imageBg}`}
      >
        <ProductImage
          product={product}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </button>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {product.category && (
          <p
            className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${
              theme.isDark ? 'text-slate-400' : 'text-stone-500'
            }`}
          >
            {product.category}
          </p>
        )}

        <h2
          className={`mt-1 font-serif text-lg font-bold leading-tight sm:text-xl ${theme.heading}`}
        >
          <button
            type="button"
            onClick={openDetail}
            className={`cursor-pointer text-left transition-colors ${
              theme.isDark ? 'hover:text-slate-300' : 'hover:text-stone-700'
            }`}
          >
            {product.name}
          </button>
        </h2>

        {product.description && (
          <p className={`mt-2 whitespace-pre-line text-sm leading-relaxed ${theme.body}`}>
            {product.description}
          </p>
        )}

        {product.variants.length > 0 && (
          <div className="mt-4 space-y-3">
            <div>
              <span className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${theme.muted}`}>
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
                      style={active ? getBrandActionStyle(primaryColor) : undefined}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-transparent'
                          : anyStock
                            ? theme.isDark
                              ? 'border-slate-600 bg-transparent text-slate-200 hover:border-slate-400'
                              : 'border-stone-300 bg-transparent text-stone-700 hover:border-stone-500'
                            : theme.isDark
                              ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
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
                <span className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${theme.muted}`}>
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
                          style={active ? getBrandActionStyle(primaryColor) : undefined}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-transparent'
                              : isUnavailable
                                ? theme.isDark
                                  ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                                  : 'border-stone-200 bg-stone-100 text-stone-400 line-through'
                                : theme.isDark
                                  ? 'border-slate-600 bg-transparent text-slate-200 hover:border-slate-400'
                                  : 'border-stone-300 bg-transparent text-stone-700 hover:border-stone-500'
                          }`}
                        >
                          {size.size}
                        </button>
                        {isLowStock && (
                          <span className={`text-[9px] font-semibold ${theme.isDark ? 'text-amber-400' : 'text-amber-700'}`}>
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

        <div className={`mt-auto flex items-end justify-between gap-3 border-t pt-4 ${theme.border}`}>
          <div className="min-w-0">
            <span className={`block text-[10px] uppercase tracking-wide ${theme.faint}`}>
              {retailPriceLabel}
            </span>
            {hasVariantPriceRange && (
              <span
                className={`block text-[10px] font-semibold ${
                  theme.isDark ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              >
                Desde ${minVariantPrice.toLocaleString('es-MX')}
              </span>
            )}
            <span className={`text-lg font-bold ${theme.heading}`}>
              {formatCatalogPrice(selectedUnitPrice)}
            </span>
            {showWholesalePrice && (
              <span
                className={`ml-2 text-[11px] font-semibold ${
                  theme.isDark ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              >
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
                ? getBrandActionStyle(primaryColor)
                : undefined
            }
            className={`inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-sm ${
              justAdded ? 'bg-emerald-600 text-white' : ''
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

function MinimalProductCard(props: ProductCardProps) {
  const {
    product,
    primaryColor,
    option1Label,
    option2Label,
    retailPriceLabel,
    wholesalePriceLabel,
  } = props
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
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

  const imageUrl = product.processedImage || product.originalImage
  const monogram = product.name.trim().charAt(0).toUpperCase() || '?'

  return (
    <article
      className={`min-w-0 rounded-2xl border p-3.5 shadow-2xs ${theme.card}`}
    >
      <div className="flex items-start gap-3">
        {imageUrl ? (
          <button
            type="button"
            onClick={openDetail}
            aria-label={`Ver detalle de ${product.name}`}
            className={`h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-full ring-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 ${theme.border} ${theme.imageBg}`}
          >
            <ProductImage
              product={product}
              className="h-full w-full object-cover"
            />
          </button>
        ) : (
          <span
            aria-hidden
            style={getBrandActionStyle(primaryColor)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-black"
          >
            {monogram}
          </span>
        )}

        <div className="min-w-0 flex-1">
          {product.category && (
            <p className={`text-[9px] font-semibold uppercase tracking-[0.16em] ${theme.faint}`}>
              {product.category}
            </p>
          )}
          <h2 className={`mt-0.5 font-serif text-base font-bold leading-snug ${theme.heading}`}>
            <button
              type="button"
              onClick={openDetail}
              className={`cursor-pointer text-left transition-colors ${
                theme.isDark ? 'hover:text-slate-300' : 'hover:text-stone-700'
              }`}
            >
              {product.name}
            </button>
          </h2>
          {product.description && (
            <p className={`mt-1 line-clamp-2 text-[11px] leading-snug ${theme.muted}`}>
              {product.description}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          {hasVariantPriceRange && (
            <span
              className={`block text-[9px] font-semibold ${
                theme.isDark ? 'text-emerald-400' : 'text-emerald-600'
              }`}
            >
              Desde ${minVariantPrice.toLocaleString('es-MX')}
            </span>
          )}
          <span className={`block text-base font-extrabold leading-tight ${theme.heading}`}>
            {formatCatalogPrice(selectedUnitPrice)}
          </span>
          <span className={`block text-[9px] uppercase tracking-wide ${theme.faint}`}>
            {retailPriceLabel}
          </span>
          {showWholesalePrice && (
            <span
              className={`mt-0.5 block text-[10px] font-bold ${
                theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            >
              {wholesalePriceLabel}{' '}
              {formatCatalogPrice(product.wholesalePrice)}
            </span>
          )}
        </div>
      </div>

      <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 ${theme.border}`}>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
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
                style={active ? getBrandActionStyle(primaryColor) : undefined}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-transparent'
                    : anyStock
                      ? theme.isDark
                        ? 'border-slate-600 bg-slate-800 text-slate-200'
                        : 'border-slate-200 bg-white text-slate-600'
                      : theme.isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                        : 'border-slate-100 bg-slate-100 text-slate-400 line-through'
                }`}
              >
                {variant.color}
              </button>
            )
          })}
          {activeVariant?.sizes.map((size) => {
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
                style={active ? getBrandActionStyle(primaryColor) : undefined}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  active
                    ? 'border-transparent'
                    : isUnavailable
                      ? theme.isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                        : 'border-slate-100 bg-slate-100 text-slate-400 line-through'
                      : theme.isDark
                        ? 'border-slate-600 bg-slate-800 text-slate-200'
                        : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {size.size}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          disabled={!hasAvailableSizes}
          onClick={() => handleAdd(1)}
          style={
            hasAvailableSizes && !justAdded
              ? getBrandActionStyle(primaryColor)
              : undefined
          }
          className={`inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full px-3 text-[11px] font-bold text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
            justAdded ? 'bg-emerald-600 text-white' : ''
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
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Agregar
            </>
          )}
        </button>
      </div>
    </article>
  )
}

function BoutiqueProductCard(props: ProductCardProps) {
  const { product } = props
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
  const state = useProductCardState(props)
  const {
    selectedUnitPrice,
    hasVariantPriceRange,
    minVariantPrice,
    openDetail,
  } = state

  return (
    <article className="min-w-0">
      <button
        type="button"
        onClick={openDetail}
        aria-label={`Ver detalle de ${product.name}`}
        className={`group flex w-full cursor-pointer flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          theme.isDark
            ? 'focus-visible:ring-slate-300 focus-visible:ring-offset-slate-950'
            : 'focus-visible:ring-slate-900 focus-visible:ring-offset-white'
        }`}
      >
        <div
          className={`relative aspect-square w-full overflow-hidden rounded-2xl border ${
            theme.isDark
              ? 'border-slate-700/70 bg-slate-800/70'
              : 'border-slate-200/80 bg-slate-100/80'
          }`}
        >
          <ProductImage
            product={product}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>

        <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
          <h2
            className={`line-clamp-2 text-sm font-medium leading-snug ${theme.heading}`}
          >
            {product.name}
          </h2>
          <span
            className={`mt-0.5 text-base font-extrabold tracking-tight ${theme.heading}`}
          >
            {hasVariantPriceRange
              ? `Desde ${formatCatalogPrice(minVariantPrice)}`
              : formatCatalogPrice(selectedUnitPrice)}
          </span>
        </div>
      </button>
    </article>
  )
}

function WholesaleProductCard(props: ProductCardProps) {
  const {
    product,
    primaryColor,
    option1Label,
    option2Label,
    retailPriceLabel,
    wholesalePriceLabel,
  } = props
  const theme = getSurfaceThemeClasses(props.surfaceTheme)
  const state = useProductCardState(props)
  const {
    selectedColor,
    selectedSize,
    activeVariant,
    selectedUnitPrice,
    hasAvailableSizes,
    justAdded,
    isSizePurchasable,
    getSizeAvailability,
    handleSelectColor,
    handleSelectSize,
    openDetail,
    handleAdd,
  } = state
  const [quantity, setQuantity] = useState(1)

  const comboPrice = product.wholesalePrice > 0 ? product.wholesalePrice : 0
  const savings = comboPrice > 0 ? Math.max(0, selectedUnitPrice - comboPrice) : 0
  const savingsPercent =
    savings > 0 && selectedUnitPrice > 0
      ? Math.round((savings / selectedUnitPrice) * 100)
      : 0
  const maxQuantity =
    state.productTracksStock &&
    state.selectedSizeObj &&
    typeof state.selectedSizeObj.stock === 'number'
      ? Math.max(1, state.selectedSizeObj.stock)
      : 99
  const imageUrl = product.processedImage || product.originalImage
  const monogram = product.name.trim().charAt(0).toUpperCase() || '?'

  return (
    <article
      className={`min-w-0 overflow-hidden rounded-2xl border shadow-2xs ${theme.card}`}
    >
      <div className="flex gap-3 p-3">
        {imageUrl ? (
          <button
            type="button"
            onClick={openDetail}
            aria-label={`Ver detalle de ${product.name}`}
            className={`h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 sm:h-24 sm:w-24 ${theme.imageBg}`}
          >
            <ProductImage
              product={product}
              className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
            />
          </button>
        ) : (
          <span
            aria-hidden
            style={getBrandActionStyle(primaryColor)}
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl text-lg font-black sm:h-24 sm:w-24"
          >
            {monogram}
          </span>
        )}

        <div className="min-w-0 flex-1">
          {product.category && (
            <p className={`text-[9px] font-semibold uppercase tracking-[0.16em] ${theme.faint}`}>
              {product.category}
            </p>
          )}
          <h2 className={`mt-0.5 text-sm font-extrabold leading-snug sm:text-base ${theme.heading}`}>
            <button
              type="button"
              onClick={openDetail}
              className={`line-clamp-2 cursor-pointer text-left transition-colors ${
                theme.isDark ? 'hover:text-slate-300' : 'hover:text-gray-700'
              }`}
            >
              {product.name}
            </button>
          </h2>
          {product.description && (
            <p className={`mt-1 line-clamp-2 text-[11px] leading-snug ${theme.muted}`}>
              {product.description}
            </p>
          )}
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-[9px] uppercase tracking-wide ${theme.faint}`}>
              {retailPriceLabel}
            </span>
            <span className={`text-lg font-extrabold leading-none ${theme.heading}`}>
              {formatCatalogPrice(selectedUnitPrice)}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 px-3 pb-3">
        {comboPrice > 0 && (
          <div
            className={`grid grid-cols-2 gap-2 rounded-xl border p-2.5 ${
              theme.isDark
                ? 'border-emerald-700/50 bg-emerald-950/40'
                : 'border-emerald-200 bg-emerald-50/70'
            }`}
          >
            <div>
              <span className={`block text-[9px] font-semibold uppercase tracking-wide ${theme.muted}`}>
                {retailPriceLabel}
              </span>
              <span className={`text-sm font-bold line-through decoration-1 ${theme.body}`}>
                {formatCatalogPrice(selectedUnitPrice)}
              </span>
            </div>
            <div
              className={`border-l pl-2 ${
                theme.isDark ? 'border-emerald-800/70' : 'border-emerald-200'
              }`}
            >
              <span
                className={`block text-[9px] font-semibold uppercase tracking-wide ${
                  theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                {wholesalePriceLabel}
              </span>
              <span
                className={`text-base font-extrabold ${
                  theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                {formatCatalogPrice(comboPrice)}
              </span>
              {savings > 0 && (
                <span
                  className={`mt-0.5 inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                    theme.isDark
                      ? 'bg-emerald-900/60 text-emerald-200'
                      : 'bg-white text-emerald-700'
                  }`}
                >
                  Ahorra {formatCatalogPrice(savings)} ({savingsPercent}%)
                </span>
              )}
            </div>
          </div>
        )}

        {product.variants.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {product.variants.map((variant) => {
              const anyStock = variant.sizes.some(isSizePurchasable)
              const active = selectedColor === variant.color
              return (
                <button
                  key={variant.color}
                  type="button"
                  disabled={!anyStock}
                  onClick={() => {
                    handleSelectColor(variant.color)
                    setQuantity(1)
                  }}
                  aria-label={`${option1Label}: ${variant.color}`}
                  style={active ? getBrandActionStyle(primaryColor) : undefined}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    active
                      ? 'border-transparent'
                      : anyStock
                        ? theme.isDark
                          ? 'border-slate-600 bg-slate-800 text-slate-200'
                          : 'border-slate-200 bg-white text-slate-600'
                        : theme.isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                          : 'border-slate-100 bg-slate-100 text-slate-400 line-through'
                  }`}
                >
                  {variant.color}
                </button>
              )
            })}
            {activeVariant?.sizes.map((size) => {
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
                  aria-label={`${option2Label}: ${size.size}`}
                  style={active ? getBrandActionStyle(primaryColor) : undefined}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    active
                      ? 'border-transparent'
                      : isUnavailable
                        ? theme.isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
                          : 'border-slate-100 bg-slate-100 text-slate-400 line-through'
                        : theme.isDark
                          ? 'border-slate-600 bg-slate-800 text-slate-200'
                          : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {size.size}
                </button>
              )
            })}
          </div>
        )}

        <div className="flex items-center gap-2">
          <div
            className={`inline-flex shrink-0 items-center rounded-full border ${
              theme.isDark
                ? 'border-slate-700 bg-slate-800/80'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setQuantity((current) => Math.max(1, current - 1))
              }
              disabled={quantity <= 1}
              aria-label="Disminuir cantidad"
              className={`flex h-8 w-8 cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:opacity-40 ${theme.body}`}
            >
              <Minus className="h-3.5 w-3.5" aria-hidden />
            </button>
            <span className={`min-w-6 text-center text-xs font-bold ${theme.heading}`}>
              {quantity}
            </span>
            <button
              type="button"
              onClick={() =>
                setQuantity((current) => Math.min(maxQuantity, current + 1))
              }
              disabled={quantity >= maxQuantity}
              aria-label="Aumentar cantidad"
              className={`flex h-8 w-8 cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:opacity-40 ${theme.body}`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>

          <button
            type="button"
            disabled={!hasAvailableSizes}
            onClick={() => {
              handleAdd(quantity)
              setQuantity(1)
            }}
            style={
              hasAvailableSizes && !justAdded
                ? getBrandActionStyle(primaryColor)
                : undefined
            }
            className={`inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white shadow-sm transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
              justAdded ? 'bg-emerald-600 text-white' : ''
            }`}
          >
            {!hasAvailableSizes ? (
              'Agotado'
            ) : justAdded ? (
              <>
                <Check className="h-4 w-4" aria-hidden />
                Agregado
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden />
                Agregar al pedido
              </>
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
    case 'minimal':
      return <MinimalProductCard {...props} cardVariant={variant} />
    case 'wholesale':
      return <WholesaleProductCard {...props} cardVariant={variant} />
    case 'boutique':
      return <BoutiqueProductCard {...props} cardVariant={variant} />
    case 'classic':
    default:
      return <ClassicProductCard {...props} cardVariant={variant} />
  }
}

export { ProductCard as PublicProductCard }
