import { getEffectiveBasePrice, normalizePriceOverride } from '@/src/lib/pricing'
import type { ProductAddonOption } from '@/src/lib/addons'
import type { ColorVariant, SizeVariant } from '@/src/types/catalog'

export const DEFAULT_CART_UPSELL_LIMIT = 2

export interface CartUpsellCandidateProduct {
  id: string
  name: string
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string | null
  originalImage?: string | null
  trackStock: boolean
  isActive?: boolean
  isInternalSupply?: boolean
  variants: ColorVariant[]
  addons?: ProductAddonOption[]
}

export interface CartUpsellCartItemRef {
  productId: string
  quantity: number
}

export interface CartUpsellSuggestion {
  productId: string
  name: string
  category: string | null
  displayPrice: number
  imageUrl: string | null
  retailPrice: number
  wholesalePrice: number
  defaultColor: string
  defaultSize: string
  variantPriceOverride: number | null
  maxStock?: number
  requiresDetailSelection: boolean
}

function normalizeCategory(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase()
  return trimmed ? trimmed : null
}

function isSizePurchasable(
  size: SizeVariant,
  productTracksStock: boolean,
  storeTracksStock: boolean
): boolean {
  if (!productTracksStock) return true
  if (!size.available) return false
  if (!storeTracksStock) return true
  if (typeof size.stock !== 'number') return true
  return size.stock > 0
}

/**
 * Selects up to `limit` complementary, in-stock products not yet in `cartItems`.
 * Prioritizes items from categories not already in the cart, then more
 * affordable items, preserving catalog order on ties.
 */
export function selectCartUpsellSuggestions(params: {
  products: readonly CartUpsellCandidateProduct[]
  cartItems: readonly CartUpsellCartItemRef[]
  trackStock?: boolean
  limit?: number
}): CartUpsellSuggestion[] {
  const limit = Math.max(
    0,
    Math.floor(params.limit ?? DEFAULT_CART_UPSELL_LIMIT)
  )
  if (limit === 0) return []

  const activeCartItems = params.cartItems.filter((item) => item.quantity > 0)
  if (activeCartItems.length === 0) return []

  const inCartIds = new Set(activeCartItems.map((item) => item.productId))
  const storeTracksStock = Boolean(params.trackStock)

  const cartCategories = new Set<string>()
  for (const product of params.products) {
    if (!inCartIds.has(product.id)) continue
    const category = normalizeCategory(product.category)
    if (category) cartCategories.add(category)
  }

  interface RankedSuggestion {
    suggestion: CartUpsellSuggestion
    complementRank: number
    priceRank: number
    originalIndex: number
  }

  const candidates: RankedSuggestion[] = []

  params.products.forEach((product, originalIndex) => {
    if (inCartIds.has(product.id)) return
    if (product.isActive === false) return
    if (product.isInternalSupply === true) return

    const purchasableOptions: Array<{
      color: string
      size: SizeVariant
      effectivePrice: number
    }> = []

    for (const variant of product.variants) {
      for (const size of variant.sizes) {
        if (!isSizePurchasable(size, product.trackStock, storeTracksStock)) {
          continue
        }
        purchasableOptions.push({
          color: variant.color,
          size,
          effectivePrice: getEffectiveBasePrice(
            product.retailPrice,
            size.priceOverride
          ),
        })
      }
    }

    if (product.variants.length > 0 && purchasableOptions.length === 0) {
      return
    }

    const firstOption = purchasableOptions[0] ?? null
    const defaultColor = firstOption?.color || 'Único'
    const defaultSize = firstOption?.size.size || 'Única'
    const variantPriceOverride = normalizePriceOverride(
      firstOption?.size.priceOverride
    )
    const displayPrice = firstOption
      ? firstOption.effectivePrice
      : getEffectiveBasePrice(product.retailPrice, null)

    const productTracksStock = storeTracksStock && product.trackStock
    const maxStock =
      productTracksStock &&
      firstOption &&
      typeof firstOption.size.stock === 'number'
        ? firstOption.size.stock
        : undefined

    const hasAvailableAddons = (product.addons ?? []).some(
      (addon) => addon.isAvailable !== false
    )
    const requiresDetailSelection =
      hasAvailableAddons || purchasableOptions.length > 1

    const normalizedCategory = normalizeCategory(product.category)
    const complementRank =
      cartCategories.size > 0 && normalizedCategory
        ? cartCategories.has(normalizedCategory)
          ? 2
          : 0
        : 1

    candidates.push({
      suggestion: {
        productId: product.id,
        name: product.name,
        category: product.category,
        displayPrice,
        imageUrl: product.processedImage || product.originalImage || null,
        retailPrice: product.retailPrice,
        wholesalePrice: product.wholesalePrice,
        defaultColor,
        defaultSize,
        variantPriceOverride,
        maxStock,
        requiresDetailSelection,
      },
      complementRank,
      priceRank:
        displayPrice > 0 ? displayPrice : Number.MAX_SAFE_INTEGER,
      originalIndex,
    })
  })

  candidates.sort((a, b) => {
    if (a.complementRank !== b.complementRank) {
      return a.complementRank - b.complementRank
    }
    if (a.priceRank !== b.priceRank) {
      return a.priceRank - b.priceRank
    }
    return a.originalIndex - b.originalIndex
  })

  return candidates.slice(0, limit).map((entry) => entry.suggestion)
}
