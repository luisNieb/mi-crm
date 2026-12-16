import type { ColorVariant } from '@/src/types/catalog'

export interface PublicProduct {
  id: string
  name: string
  description: string | null
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string | null
  originalImage?: string | null
  secondaryImageUrl?: string | null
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

export type PublicAddToCart = (
  item: PublicAddToCartItem,
  quantity?: number
) => void
