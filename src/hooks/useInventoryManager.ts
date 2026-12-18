'use client'

import { useEffect, useState, useTransition } from 'react'

import { ColorVariant } from '@/src/types/catalog'
import type { ProductAddonRecord } from '@/src/modules/inventory/inventory.types'
import {
  bulkUpdateProductsAction,
  toggleProductActiveAction,
  toggleProductTrackStockAction,
  toggleVariantSizeAction,
  updateProductPricesAction,
  updateProductVariantPriceAction,
} from '../app/actions/product.actions'

const NETWORK_ERROR =
  'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.'

export interface InventoryProduct {
  id: string
  name: string
  description: string | null
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string | null
  secondaryImageUrl?: string | null
  isActive: boolean
  trackStock: boolean
  isInternalSupply: boolean
  unitCost: number | null
  lowStockThreshold: number | null
  variants: ColorVariant[]
  addons?: ProductAddonRecord[]
}

export function useInventoryManager(initialProducts: InventoryProduct[]) {
  const [products, setProducts] = useState<InventoryProduct[]>(initialProducts)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [busyProductId, setBusyProductId] = useState<string | null>(null)
  const [isBulkPending, startBulkTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  // Sincroniza el estado local cada vez que el Server Component entrega una
  // página nueva (cambio de página/filtros, router.refresh() o revalidatePath),
  // porque useState solo usa el valor inicial al montar. El disable es
  // intencional: el estado también se actualiza de forma optimista y debe
  // reemplazarse con la verdad del servidor.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setProducts(initialProducts)
    setSelectedIds([])
  }, [initialProducts])
  /* eslint-enable react-hooks/set-state-in-effect */

  const clearError = () => setError(null)

  // 1. Toggle optimista de modelo completo (Encender / Apagar)
  const handleToggleActive = async (productId: string, nextActive: boolean) => {
    const previousProducts = products
    setError(null)
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, isActive: nextActive } : p))
    )
    setBusyProductId(productId)
    try {
      const result = await toggleProductActiveAction(productId, nextActive)
      if (!result.success) {
        // Revertir si el servidor rechazó el cambio
        setProducts(previousProducts)
        setError(result.error)
      }
    } catch {
      // Revertir en caso de fallo de red
      setProducts(previousProducts)
      setError(NETWORK_ERROR)
    } finally {
      setBusyProductId(null)
    }
  }

  // 1.5. Toggle optimista de control de existencias por producto
  const handleToggleTrackStock = async (productId: string) => {
    const target = products.find((product) => product.id === productId)
    if (!target) return
    const previousProducts = products
    const nextTrackStock = !target.trackStock

    setError(null)
    setProducts((prev) =>
      prev.map((product) =>
        product.id === productId
          ? { ...product, trackStock: nextTrackStock }
          : product
      )
    )
    setBusyProductId(productId)

    try {
      const result = await toggleProductTrackStockAction(productId)
      if (!result.success) {
        setProducts(previousProducts)
        setError(result.error)
        return
      }
      setProducts((prev) =>
        prev.map((product) =>
          product.id === productId
            ? { ...product, trackStock: result.trackStock }
            : product
        )
      )
    } catch {
      setProducts(previousProducts)
      setError(NETWORK_ERROR)
    } finally {
      setBusyProductId(null)
    }
  }

  // 1.8. Actualización instantánea tras editar nombre, descripción / tipo de inventario
  const handleProductDetailsUpdated = (
    productId: string,
    details: { name: string; description: string | null; trackStock: boolean }
  ) => {
    setError(null)
    setProducts((prev) =>
      prev.map((product) => {
        if (product.id !== productId) return product
        return {
          ...product,
          name: details.name,
          description: details.description,
          trackStock: details.trackStock,
          variants: details.trackStock
            ? product.variants
            : product.variants.map((variant) => ({
                ...variant,
                sizes: variant.sizes.map((size) => ({
                  ...size,
                  available: true,
                })),
              })),
        }
      })
    )
  }

  // 1.75. Edición rápida de precio específico por variante/talla
  const handleUpdateVariantPrice = async (
    productId: string,
    colorName: string,
    sizeName: string,
    priceOverride: number | null
  ) => {
    const previousProducts = products
    const normalizedOverride =
      priceOverride !== null && priceOverride > 0 ? priceOverride : null
    const normalizedColor = colorName.trim().toLowerCase()
    const normalizedSize = sizeName.trim().toLowerCase()

    setError(null)
    setProducts((prev) =>
      prev.map((product) => {
        if (product.id !== productId) return product
        return {
          ...product,
          variants: product.variants.map((variant) =>
            variant.color.trim().toLowerCase() !== normalizedColor
              ? variant
              : {
                  ...variant,
                  sizes: variant.sizes.map((sizeObj) =>
                    sizeObj.size.trim().toLowerCase() !== normalizedSize
                      ? sizeObj
                      : { ...sizeObj, priceOverride: normalizedOverride }
                  ),
                }
          ),
        }
      })
    )
    setBusyProductId(productId)

    try {
      const result = await updateProductVariantPriceAction(
        productId,
        colorName,
        sizeName,
        normalizedOverride
      )
      if (!result.success) {
        setProducts(previousProducts)
        setError(result.error)
        return
      }
      setProducts((prev) =>
        prev.map((product) =>
          product.id === productId
            ? { ...product, variants: result.variants }
            : product
        )
      )
    } catch {
      setProducts(previousProducts)
      setError(NETWORK_ERROR)
    } finally {
      setBusyProductId(null)
    }
  }

  // 2. Toggle optimista de una talla/medida específica
  const handleToggleSize = async (
    productId: string,
    colorName: string,
    sizeName: string
  ) => {
    const previousProducts = products
    setError(null)

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p
        return {
          ...p,
          variants: p.variants.map((v) =>
            v.color !== colorName
              ? v
              : {
                  ...v,
                  sizes: v.sizes.map((s) =>
                    s.size === sizeName ? { ...s, available: !s.available } : s
                  ),
                }
          ),
        }
      })
    )

    try {
      const result = await toggleVariantSizeAction(
        productId,
        colorName,
        sizeName
      )
      if (!result.success) {
        setProducts(previousProducts)
        setError(result.error)
      }
    } catch {
      setProducts(previousProducts)
      setError(NETWORK_ERROR)
    }
  }

  // 3. Edición rápida de precios menudeo / mayoreo
  const handleUpdatePrices = async (
    productId: string,
    retailPrice: number,
    wholesalePrice: number
  ) => {
    const previousProducts = products
    setError(null)
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, retailPrice, wholesalePrice } : p
      )
    )
    setBusyProductId(productId)
    try {
      const result = await updateProductPricesAction(
        productId,
        retailPrice,
        wholesalePrice
      )
      if (!result.success) {
        setProducts(previousProducts)
        setError(result.error)
      }
    } catch {
      setProducts(previousProducts)
      setError(NETWORK_ERROR)
    } finally {
      setBusyProductId(null)
    }
  }

  // 4. Actualización instantánea de las fotos tras guardarlas en el modal
  const handleImageUpdated = (
    productId: string,
    imageUrl: string | null,
    secondaryImageUrl?: string | null
  ) => {
    setError(null)
    setProducts((prev) =>
      prev.map((product) =>
        product.id === productId
          ? {
              ...product,
              processedImage: imageUrl,
              secondaryImageUrl:
                secondaryImageUrl === undefined
                  ? product.secondaryImageUrl
                  : secondaryImageUrl,
            }
          : product
      )
    )
  }

  // 4.5. Actualización instantánea de extras/modificadores
  const handleAddonsUpdated = (
    productId: string,
    addons: ProductAddonRecord[]
  ) => {
    setError(null)
    setProducts((prev) =>
      prev.map((product) =>
        product.id === productId ? { ...product, addons } : product
      )
    )
  }

  // 5. Selección múltiple y acciones masivas
  const toggleSelect = (productId: string) => {
    setSelectedIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    )
  }

  const clearSelection = () => setSelectedIds([])

  const executeBulkAction = (
    operation: 'PRICE_DELTA' | 'PRICE_PERCENTAGE' | 'SET_ACTIVE' | 'SET_INACTIVE',
    value?: number
  ) => {
    if (selectedIds.length === 0) return
    setError(null)

    startBulkTransition(async () => {
      try {
        const result = await bulkUpdateProductsAction({
          productIds: selectedIds,
          operation,
          value,
        })

        if (!result.success) {
          setError(result.error)
          return
        }

        setProducts((prev) =>
          prev.map((p) => {
            if (!selectedIds.includes(p.id)) return p
            if (operation === 'SET_ACTIVE') return { ...p, isActive: true }
            if (operation === 'SET_INACTIVE') return { ...p, isActive: false }
            if (typeof value === 'number') {
              const nextRetail =
                operation === 'PRICE_DELTA'
                  ? Math.max(0, p.retailPrice + value)
                  : Math.max(0, Math.round(p.retailPrice * (1 + value / 100)))
              const nextWholesale =
                operation === 'PRICE_DELTA'
                  ? Math.max(0, p.wholesalePrice + value)
                  : Math.max(0, Math.round(p.wholesalePrice * (1 + value / 100)))
              return { ...p, retailPrice: nextRetail, wholesalePrice: nextWholesale }
            }
            return p
          })
        )

        setSelectedIds([])
      } catch {
        setError(NETWORK_ERROR)
      }
    })
  }

  return {
    products,
    selectedIds,
    toggleSelect,
    clearSelection,
    busyProductId,
    isBulkPending,
    error,
    clearError,
    handleToggleActive,
    handleToggleTrackStock,
    handleProductDetailsUpdated,
    handleToggleSize,
    handleUpdateVariantPrice,
    handleUpdatePrices,
    handleImageUpdated,
    handleAddonsUpdated,
    executeBulkAction,
  }
}
