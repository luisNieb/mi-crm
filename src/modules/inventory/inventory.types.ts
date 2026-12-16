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
}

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
