'use client'

import { useEffect, useRef, useState } from 'react'
import { getEffectiveBasePrice } from '@/src/lib/pricing'
import type { SizeVariant } from '@/src/types/catalog'
import type { PublicAddToCart, PublicProduct } from './product.types'

interface UseProductCardStateParams {
  product: PublicProduct
  trackStock: boolean
  onAddToCart: PublicAddToCart
  onOpenDetail?: (
    product: PublicProduct,
    color: string,
    size: string
  ) => void
}

export function formatCatalogPrice(value: number): string {
  return `$${value.toLocaleString('es-MX')}`
}

export function useProductCardState({
  product,
  trackStock,
  onAddToCart,
  onOpenDetail,
}: UseProductCardStateParams) {
  const productTracksStock = trackStock && product.trackStock
  const justAddedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Un producto preparado sin control de stock nunca se marca agotado.
  // Con control activo, una talla requiere available y piezas (o no reportar stock).
  const isSizePurchasable = (size: SizeVariant) => {
    if (!product.trackStock) return true
    if (!size.available) return false
    if (!trackStock) return true
    if (typeof size.stock !== 'number') return true
    return size.stock > 0
  }

  const firstAvailableVariant =
    product.variants.find((variant) =>
      variant.sizes.some(isSizePurchasable)
    ) || product.variants[0]

  const [selectedColor, setSelectedColor] = useState<string>(
    firstAvailableVariant?.color || 'Único'
  )

  const activeVariant = product.variants.find(
    (variant) => variant.color === selectedColor
  )
  const firstAvailableSize =
    activeVariant?.sizes.find(isSizePurchasable)?.size || ''

  const [selectedSize, setSelectedSize] = useState<string>(firstAvailableSize)
  const [justAdded, setJustAdded] = useState(false)

  useEffect(() => {
    return () => {
      if (justAddedTimerRef.current) clearTimeout(justAddedTimerRef.current)
    }
  }, [])

  const selectedSizeObj = activeVariant?.sizes.find(
    (size) => size.size === selectedSize
  )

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

  const hasAvailableSizes =
    activeVariant?.sizes.some(isSizePurchasable) ??
    product.variants.length === 0

  // El precio secundario solo se muestra cuando aporta información real:
  // debe existir (> 0) y ser distinto del precio principal.
  const showWholesalePrice =
    product.wholesalePrice > 0 &&
    product.wholesalePrice !== product.retailPrice

  const handleSelectColor = (color: string) => {
    setSelectedColor(color)
    const variant = product.variants.find((item) => item.color === color)
    const nextSize = variant?.sizes.find(isSizePurchasable)?.size || ''
    setSelectedSize(nextSize)
    setJustAdded(false)
  }

  const handleSelectSize = (size: string) => {
    setSelectedSize(size)
    setJustAdded(false)
  }

  const openDetail = () => {
    onOpenDetail?.(product, selectedColor, selectedSize)
  }

  const handleAdd = (quantity = 1) => {
    if (!hasAvailableSizes) return
    // Si el producto tiene extras activos, abrimos el detalle para elegirlos.
    if ((product.addons ?? []).some((addon) => addon.isAvailable !== false)) {
      openDetail()
      return
    }
    const sizeToUse = selectedSize || 'Única'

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
        size: sizeToUse,
        retailPrice: product.retailPrice,
        wholesalePrice: product.wholesalePrice,
        variantPriceOverride: selectedPriceOverride,
        maxStock,
      },
      quantity
    )

    setJustAdded(true)
    if (justAddedTimerRef.current) clearTimeout(justAddedTimerRef.current)
    justAddedTimerRef.current = setTimeout(() => setJustAdded(false), 900)
  }

  const getSizeAvailability = (size: SizeVariant) => {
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

    return { isSoldOut, isUnavailable, isLowStock }
  }

  return {
    product,
    productTracksStock,
    selectedColor,
    selectedSize,
    activeVariant,
    selectedSizeObj,
    selectedUnitPrice,
    selectedPriceOverride,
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
  }
}
