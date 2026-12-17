export type StatusFilter = 'ALL' | 'PUBLIC' | 'INTERNAL' | 'LOW_STOCK'

export interface ProductAddonInput {
  id?: string
  name: string
  price: number
  isAvailable?: boolean
  sortOrder?: number
}

export interface ProductAddonRecord {
  id: string
  name: string
  price: number
  isAvailable: boolean
  sortOrder: number
}

export interface CreateInventoryItemInput {
  name: string
  description?: string | null
  category?: string | null
  isInternalSupply: boolean
  retailPrice?: number
  wholesalePrice?: number
  originalImage?: string | null
  processedImage?: string | null
  trackStock: boolean
  lowStockThreshold?: number | null
  initialStock?: number
  initialTotalCost?: number
  deductInitialCostFromCash?: boolean
  addons?: ProductAddonInput[]
}

export type UpdateProductAddonsActionResult =
  | { success: true; addons: ProductAddonRecord[] }
  | { success: false; error: string }

export type CreateInventoryItemActionResult =
  | { success: true; productId: string }
  | { success: false; error: string }

export interface RestockProductInput {
  productId: string
  quantityAdded: number
  totalCost: number
  notes?: string | null
  deductFromCash?: boolean
  color?: string | null
  size?: string | null
}

export type RestockProductActionResult =
  | {
      success: true
      restockId: string
      newTotalStock: number
      unitCost: number
    }
  | { success: false; error: string }
