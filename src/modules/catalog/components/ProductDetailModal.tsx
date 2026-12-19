'use client'

import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { Chip } from '@/src/components/ui/Chip'
import {
  getSurfaceThemeClasses,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import type {
  PublicAddToCart,
  PublicProduct,
} from '@/src/modules/catalog/product.types'
import type { SizeVariant } from '@/src/types/catalog'
import { getEffectiveBasePrice } from '@/src/lib/pricing'
import {
  formatAddonPrice,
  getAddonsUnitTotal,
  roundAddonMoney,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'

interface ProductDetailModalProps {
  product: PublicProduct
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  trackStock: boolean
  primaryColor: string
  surfaceTheme?: SurfaceTheme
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
  surfaceTheme = 'light',
  initialColor,
  initialSize,
  onAddToCart,
  onClose,
}: ProductDetailModalProps) {
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touchStartXRef = useRef<number | null>(null)
  const theme = getSurfaceThemeClasses(surfaceTheme)
  const chipTheme = theme.isDark ? 'dark' : 'light'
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
  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([])

  const availableAddons = (product.addons ?? []).filter(
    (addon) => addon.isAvailable !== false
  )
  const selectedAddons: SelectedAddonSnapshot[] = availableAddons
    .filter((addon) => selectedAddonIds.includes(addon.id))
    .map((addon) => ({
      id: addon.id,
      name: addon.name,
      price: roundAddonMoney(Math.max(0, Number(addon.price) || 0)),
    }))
  const addonsUnitTotal = getAddonsUnitTotal(selectedAddons)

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

  const variantGroupCount =
    product.variants.length === 0
      ? 0
      : activeVariant && activeVariant.sizes.length > 0
        ? 2
        : 1

  const mainImageUrl = product.processedImage || product.originalImage
  const images: string[] = []
  for (const url of [mainImageUrl, product.secondaryImageUrl]) {
    if (url && !images.includes(url)) images.push(url)
  }
  const monogram = product.name.trim().charAt(0).toUpperCase() || '?'
  const hasMultipleImages = images.length > 1
  const safeImageIndex = Math.min(
    activeImageIndex,
    Math.max(0, images.length - 1)
  )

  // Cuando hay control de stock mostramos las piezas disponibles de la talla
  // seleccionada (o el total del producto si no hay una talla activa).
  const stockBadgeValue = (() => {
    if (!productTracksStock) return null
    if (selectedSizeObj && typeof selectedSizeObj.stock === 'number') {
      return Math.max(0, selectedSizeObj.stock)
    }
    const knownStocks = product.variants
      .flatMap((variant) => variant.sizes.map((size) => size.stock))
      .filter((stock): stock is number => typeof stock === 'number')
    if (knownStocks.length === 0) return null
    return knownStocks.reduce((sum, stock) => sum + Math.max(0, stock), 0)
  })()

  const quantityLimit =
    productTracksStock &&
    selectedSizeObj &&
    typeof selectedSizeObj.stock === 'number' &&
    selectedSizeObj.stock > 0
      ? selectedSizeObj.stock
      : 99
  const effectiveQuantity = Math.max(1, Math.min(quantity, quantityLimit))

  // Cierre con Escape y navegación con flechas cuando hay galería.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (images.length < 2) return
      if (event.key === 'ArrowLeft') {
        setActiveImageIndex((prev) =>
          prev <= 0 ? images.length - 1 : prev - 1
        )
      }
      if (event.key === 'ArrowRight') {
        setActiveImageIndex((prev) => (prev + 1) % images.length)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, images.length])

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
    setQuantity(1)
    setJustAdded(false)
  }

  const handleSelectSize = (size: string) => {
    setSelectedSize(size)
    setQuantity(1)
    setJustAdded(false)
  }

  const toggleAddon = (addonId: string) => {
    setJustAdded(false)
    setSelectedAddonIds((previous) =>
      previous.includes(addonId)
        ? previous.filter((id) => id !== addonId)
        : [...previous, addonId]
    )
  }

  const handleAdd = () => {
    if (!hasAvailableSizes || justAdded) return

    const maxStock =
      productTracksStock &&
      selectedSizeObj &&
      typeof selectedSizeObj.stock === 'number'
        ? selectedSizeObj.stock
        : undefined

    onAddToCart(
      {
        productId: product.id,
        productName: product.name,
        color: selectedColor,
        size: selectedSize || 'Única',
        retailPrice: product.retailPrice,
        wholesalePrice: product.wholesalePrice,
        variantPriceOverride: selectedPriceOverride,
        maxStock,
        selectedAddons,
      },
      effectiveQuantity
    )

    setJustAdded(true)

    // Igual que en la tarjeta, mostramos confirmación y luego cerramos.
    closeTimerRef.current = setTimeout(() => onClose(), 900)
  }

  const goToImage = (nextIndex: number) => {
    if (images.length < 2) return
    setActiveImageIndex(
      ((nextIndex % images.length) + images.length) % images.length
    )
  }

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = event.touches[0]?.clientX ?? null
  }

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current
    touchStartXRef.current = null
    if (startX === null || images.length < 2) return
    const endX = event.changedTouches[0]?.clientX
    if (typeof endX !== 'number') return
    const delta = endX - startX
    if (Math.abs(delta) < 40) return
    if (delta < 0) {
      goToImage(safeImageIndex + 1)
    } else {
      goToImage(safeImageIndex - 1)
    }
  }

  const brandActionStyle =
    hasAvailableSizes && !justAdded
      ? {
          backgroundColor: `var(--brand-primary, ${primaryColor})`,
          color: 'var(--brand-primary-fg, #ffffff)',
        }
      : justAdded
        ? { backgroundColor: '#059669', color: '#ffffff' }
        : undefined

  const stockBadgeClasses =
    stockBadgeValue === null
      ? ''
      : stockBadgeValue <= 0
        ? theme.isDark
          ? 'border-red-800/60 bg-red-950/50 text-red-300'
          : 'border-red-200 bg-red-50 text-red-700'
        : stockBadgeValue <= 3
          ? theme.isDark
            ? 'border-amber-700/60 bg-amber-950/50 text-amber-300'
            : 'border-amber-200 bg-amber-50 text-amber-700'
          : theme.isDark
            ? 'border-emerald-700/50 bg-emerald-950/50 text-emerald-300'
            : 'border-emerald-100 bg-emerald-50 text-emerald-700'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-title"
        className={`flex max-h-[92dvh] w-full max-w-lg flex-col overflow-y-auto overscroll-contain rounded-t-2xl shadow-2xl sm:max-h-[88dvh] sm:rounded-2xl ${theme.panel} ${theme.text}`}
        onClick={(event) => event.stopPropagation()}
      >
        {/* Galería / Carrusel editorial a sangre completa */}
        <div
          className={`relative aspect-[3/4] max-h-[44dvh] w-full shrink-0 touch-pan-y overflow-hidden sm:max-h-[420px] ${theme.imageBg}`}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStartXRef.current = null
          }}
        >
          {images.length === 0 ? (
            <div
              aria-label={`${product.name} sin foto`}
              className={`flex h-full w-full flex-col items-center justify-center gap-2.5 px-6 text-center ${
                theme.isDark ? 'text-slate-500' : 'text-stone-400'
              }`}
            >
              <span
                className={`flex h-20 w-20 items-center justify-center rounded-full text-3xl font-black ${
                  theme.isDark
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-white text-stone-500 shadow-sm'
                }`}
              >
                {monogram}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em]">
                Sin foto por ahora
              </span>
            </div>
          ) : (
            <div
              className="flex h-full w-full transition-transform duration-300 ease-out"
              style={{ transform: `translateX(-${safeImageIndex * 100}%)` }}
            >
              {images.map((imageUrl, index) => (
                <div key={imageUrl} className="h-full w-full shrink-0">
                  <img
                    src={imageUrl}
                    alt={
                      index === 0
                        ? product.name
                        : `${product.name} — detalle ${index}`
                    }
                    className="h-full w-full select-none object-cover object-top"
                    draggable={false}
                  />
                </div>
              ))}
            </div>
          )}

          {product.category && (
            <span
              className={`absolute left-3 top-3 max-w-[calc(100%_-_7.5rem)] truncate rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md ${
                theme.isDark
                  ? 'bg-slate-900/75 text-slate-100'
                  : 'bg-white/80 text-gray-800 dark:bg-slate-900/75 dark:text-slate-100'
              }`}
            >
              {product.category}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle del producto"
            className={`absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full shadow-sm backdrop-blur-md transition-colors cursor-pointer ${
              theme.isDark
                ? 'bg-slate-900/75 text-slate-100 hover:bg-slate-900/90'
                : 'bg-white/80 text-gray-800 hover:bg-white/95 dark:bg-slate-900/75 dark:text-slate-100'
            }`}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>

          {hasMultipleImages && (
            <>
              <button
                type="button"
                onClick={() => goToImage(safeImageIndex - 1)}
                aria-label="Imagen anterior"
                className={`absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full shadow-sm backdrop-blur-md transition-colors cursor-pointer ${
                  theme.isDark
                    ? 'bg-slate-900/75 text-slate-100 hover:bg-slate-900/90'
                    : 'bg-white/80 text-gray-800 hover:bg-white/95 dark:bg-slate-900/75 dark:text-slate-100'
                }`}
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => goToImage(safeImageIndex + 1)}
                aria-label="Siguiente imagen"
                className={`absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full shadow-sm backdrop-blur-md transition-colors cursor-pointer ${
                  theme.isDark
                    ? 'bg-slate-900/75 text-slate-100 hover:bg-slate-900/90'
                    : 'bg-white/80 text-gray-800 hover:bg-white/95 dark:bg-slate-900/75 dark:text-slate-100'
                }`}
              >
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-black/30 to-transparent px-3 pb-3 pt-8">
                <div className="pointer-events-auto flex items-center gap-1.5">
                  {images.map((imageUrl, index) => {
                    const active = index === safeImageIndex
                    return (
                      <button
                        key={imageUrl}
                        type="button"
                        onClick={() => goToImage(index)}
                        aria-label={`Ver imagen ${index + 1} de ${images.length}`}
                        aria-current={active ? 'true' : undefined}
                        style={
                          active
                            ? {
                                backgroundColor: `var(--brand-primary, ${primaryColor})`,
                              }
                            : undefined
                        }
                        className={`h-2 cursor-pointer rounded-full transition-all ${
                          active
                            ? 'w-5'
                            : `w-2 ${
                                theme.isDark ? 'bg-slate-300/60' : 'bg-white/70'
                              }`
                        }`}
                      />
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-4 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <h2
              id="product-detail-title"
              className={`text-lg font-extrabold leading-snug sm:text-xl ${theme.heading}`}
            >
              {product.name}
            </h2>
            {stockBadgeValue !== null && (
              <span
                className={`mt-0.5 shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${stockBadgeClasses}`}
              >
                Stock: {stockBadgeValue}
              </span>
            )}
          </div>

          {/* Precios */}
          <div className="mt-3 flex flex-wrap items-baseline gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                    theme.isDark
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {retailPriceLabel}
                </span>
                <span
                  className={`text-2xl font-extrabold leading-none tracking-tight ${theme.heading}`}
                >
                  {formatPrice(selectedUnitPrice)}
                </span>
              </div>
              {hasVariantPriceRange && (
                <span
                  className={`mt-1 block text-[10px] font-semibold ${
                    theme.isDark ? 'text-emerald-400' : 'text-emerald-600'
                  }`}
                >
                  Desde {formatPrice(minVariantPrice)}
                </span>
              )}
            </div>

            {product.wholesalePrice > 0 && (
              <div
                className={`inline-flex items-baseline gap-1.5 rounded-full border px-2.5 py-1.5 ${
                  theme.isDark
                    ? 'border-emerald-700/50 bg-emerald-950/50'
                    : 'border-emerald-100 bg-emerald-50'
                }`}
              >
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide ${
                    theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
                  }`}
                >
                  {wholesalePriceLabel}
                </span>
                <span
                  className={`text-sm font-extrabold leading-none ${
                    theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
                  }`}
                >
                  {formatPrice(product.wholesalePrice)}
                </span>
              </div>
            )}
          </div>

          {/* Selectores de variantes */}
          {product.variants.length > 0 && (
            <div className={`mt-4 border-t pt-4 ${theme.border}`}>
              <div
                className={`grid items-start gap-4 ${
                  variantGroupCount >= 2 ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <div className="min-w-0">
                  <span
                    className={`block truncate text-[11px] font-medium ${theme.muted}`}
                  >
                    {option1Label}:{' '}
                    <strong className={theme.heading}>{selectedColor}</strong>
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const anyStock = variant.sizes.some((size) =>
                        canBuySize(size)
                      )

                      return (
                        <Chip
                          key={variant.color}
                          size="md"
                          theme={chipTheme}
                          label={variant.color}
                          active={selectedColor === variant.color}
                          strikethrough={!anyStock}
                          onClick={() => handleSelectColor(variant.color)}
                        />
                      )
                    })}
                  </div>
                </div>

                {activeVariant && activeVariant.sizes.length > 0 && (
                  <div className="min-w-0">
                    <span
                      className={`block truncate text-[11px] font-medium ${theme.muted}`}
                    >
                      {option2Label}:{' '}
                      <strong className={theme.heading}>
                        {selectedSize || '—'}
                      </strong>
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
                        const hasOwnLowStock =
                          !isUnavailable &&
                          productTracksStock &&
                          typeof size.stock === 'number' &&
                          size.stock > 0 &&
                          size.stock <= 2

                        return (
                          <span
                            key={size.size}
                            className="relative inline-flex"
                          >
                            <Chip
                              size="md"
                              theme={chipTheme}
                              label={size.size}
                              active={
                                selectedSize === size.size && !isUnavailable
                              }
                              strikethrough={isUnavailable}
                              onClick={() => {
                                if (!isUnavailable) {
                                  handleSelectSize(size.size)
                                }
                              }}
                            />
                            {hasOwnLowStock && (
                              <span
                                title={`Poco stock: ${size.stock}`}
                                aria-label={`Poco stock: ${size.stock} piezas`}
                                className={`pointer-events-none absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 bg-amber-500 ${
                                  theme.isDark
                                    ? 'border-slate-900'
                                    : 'border-white'
                                }`}
                              />
                            )}
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Extras / modificadores opcionales */}
          {availableAddons.length > 0 && (
            <div className={`mt-4 border-t pt-4 ${theme.border}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={`text-xs font-bold uppercase tracking-wide ${theme.muted}`}>
                  Agrega extras (opcional)
                </h3>
                {addonsUnitTotal > 0 && (
                  <span className={`text-[11px] font-bold ${theme.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                    +${addonsUnitTotal.toLocaleString('es-MX', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-1.5">
                {availableAddons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id)
                  return (
                    <label
                      key={addon.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                        checked
                          ? theme.isDark
                            ? 'border-emerald-500/60 bg-emerald-950/40'
                            : 'border-emerald-300 bg-emerald-50'
                          : theme.isDark
                            ? 'border-slate-700 bg-slate-800/50 hover:border-slate-500'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAddon(addon.id)}
                          className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-300 text-emerald-600 focus:ring-emerald-600"
                        />
                        <span className={`truncate font-semibold ${theme.heading}`}>
                          {addon.name}
                        </span>
                      </span>
                      <span className={`shrink-0 text-[11px] font-bold ${theme.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                        {addon.price > 0 ? formatAddonPrice(addon.price) : 'Gratis'}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          {/* Cantidad + CTA */}
          <div className="mt-4 flex items-center gap-3">
            <div
              className={`inline-flex h-12 shrink-0 items-center overflow-hidden rounded-2xl border ${theme.border} ${theme.panelSoft}`}
            >
              <button
                type="button"
                aria-label="Disminuir cantidad"
                disabled={!hasAvailableSizes || effectiveQuantity <= 1 || justAdded}
                onClick={() =>
                  setQuantity((prev) => Math.max(1, Math.min(prev, quantityLimit) - 1))
                }
                className={`flex h-12 w-10 cursor-pointer items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${theme.text} ${
                  theme.isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-200'
                }`}
              >
                <Minus className="h-4 w-4" aria-hidden />
              </button>
              <span
                aria-live="polite"
                className={`min-w-9 text-center text-sm font-bold ${theme.heading}`}
              >
                {effectiveQuantity}
              </span>
              <button
                type="button"
                aria-label="Aumentar cantidad"
                disabled={
                  !hasAvailableSizes ||
                  effectiveQuantity >= quantityLimit ||
                  justAdded
                }
                onClick={() =>
                  setQuantity((prev) =>
                    Math.min(quantityLimit, Math.min(prev, quantityLimit) + 1)
                  )
                }
                className={`flex h-12 w-10 cursor-pointer items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${theme.text} ${
                  theme.isDark ? 'hover:bg-slate-700' : 'hover:bg-slate-200'
                }`}
              >
                <Plus className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <Button
              type="button"
              size="md"
              className="flex-1 !h-12 !rounded-2xl !px-4 !text-sm !font-bold"
              style={brandActionStyle}
              disabled={!hasAvailableSizes}
              onClick={handleAdd}
            >
              {!hasAvailableSizes
                ? 'Agotado'
                : justAdded
                  ? '✓ Agregado al carrito'
                  : `Agregar al carrito${
                      selectedUnitPrice + addonsUnitTotal > 0
                        ? ` · $${(
                            (selectedUnitPrice + addonsUnitTotal) *
                            effectiveQuantity
                          ).toLocaleString('es-MX')}`
                        : ''
                    }`}
            </Button>
          </div>

          {/* Descripción completa */}
          <div className={`mt-5 border-t pt-4 ${theme.border}`}>
            <h3
              className={`text-xs font-bold uppercase tracking-wide ${theme.muted}`}
            >
              Descripción
            </h3>
            {product.description ? (
              <p
                className={`mt-2 whitespace-pre-line text-sm leading-relaxed ${theme.body}`}
              >
                {product.description}
              </p>
            ) : (
              <p className={`mt-2 text-xs italic ${theme.faint}`}>
                Sin descripción disponible.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
