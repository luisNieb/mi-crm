'use client'

import { useState, useMemo } from 'react'

import {
  PublicProductCard,
  PublicProduct,
} from '@/src/components/shared/PublicProductCard'
import { CartDrawer } from '@/src/components/shared/CartDrawer'
import { ProductDetailModal } from '@/src/modules/catalog/components/ProductDetailModal'
import { StoreWholesaleConfig } from '@/src/lib/watsapp'
import { resolvePriceLabels } from '@/src/lib/store-labels'
import { useCart } from '@/src/hooks/useCart'

interface PublicCatalogClientProps {
  storeId: string
  storeSlug: string
  primaryColor: string
  wholesaleConfig: StoreWholesaleConfig
  trackStock: boolean
  products: PublicProduct[]
}

export function PublicCatalogClient({
  storeId,
  storeSlug,
  primaryColor,
  wholesaleConfig,
  trackStock,
  products,
}: PublicCatalogClientProps) {
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL')
  const [detail, setDetail] = useState<{
    product: PublicProduct
    color: string
    size: string
  } | null>(null)

  // Respaldamos las etiquetas de precios en el preset del giro cuando la tienda
  // todavía conserva los valores de migración ("Menudeo" / "Mayoreo").
  const resolvedConfig = useMemo<StoreWholesaleConfig>(() => {
    const { retailPriceLabel, wholesalePriceLabel } =
      resolvePriceLabels(wholesaleConfig)

    return { ...wholesaleConfig, retailPriceLabel, wholesalePriceLabel }
  }, [wholesaleConfig])

  const cart = useCart(storeId, storeSlug, resolvedConfig)

  const categories = useMemo(() => {
    const unique = new Set<string>()
    products.forEach((p) => {
      if (p.category) unique.add(p.category)
    })
    return Array.from(unique)
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === 'ALL' || p.category === selectedCategory
      if (!matchesCat) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
      )
    })
  }, [products, search, selectedCategory])

  const opt1 = resolvedConfig.option1Label || 'Color'
  const opt2 = resolvedConfig.option2Label || 'Talla'

  return (
    <div className="pb-28">
      {/* Buscador y Píldoras de Categoría */}
      <div className="mb-4 flex flex-col gap-2.5">
        <input
          type="search"
          placeholder="Buscar en el catálogo..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
        />

        {categories.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              style={
                selectedCategory === 'ALL'
                  ? { backgroundColor: primaryColor, color: '#ffffff' }
                  : undefined
              }
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                selectedCategory === 'ALL'
                  ? ''
                  : 'bg-white text-gray-700 border border-gray-200'
              }`}
            >
              Todos ({products.length})
            </button>

            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={
                  selectedCategory === cat
                    ? { backgroundColor: primaryColor, color: '#ffffff' }
                    : undefined
                }
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  selectedCategory === cat
                    ? ''
                    : 'bg-white text-gray-700 border border-gray-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Cuadrícula de Productos */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No encontramos modelos disponibles con ese filtro.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {filteredProducts.map((product) => (
            <PublicProductCard
              key={product.id}
              product={product}
              primaryColor={primaryColor}
              option1Label={opt1}
              option2Label={opt2}
              retailPriceLabel={resolvedConfig.retailPriceLabel}
              wholesalePriceLabel={resolvedConfig.wholesalePriceLabel}
              trackStock={trackStock}
              onAddToCart={cart.addItem}
              onOpenDetail={(product, color, size) =>
                setDetail({ product, color, size })
              }
            />
          ))}
        </div>
      )}

      {detail && (
        <ProductDetailModal
          product={detail.product}
          option1Label={opt1}
          option2Label={opt2}
          retailPriceLabel={resolvedConfig.retailPriceLabel}
          wholesalePriceLabel={resolvedConfig.wholesalePriceLabel}
          trackStock={trackStock}
          primaryColor={primaryColor}
          initialColor={detail.color}
          initialSize={detail.size}
          onAddToCart={cart.addItem}
          onClose={() => setDetail(null)}
        />
      )}

      <CartDrawer
        storeId={storeId}
        wholesaleConfig={resolvedConfig}
        summary={cart.summary}
        isOpen={cart.isOpen}
        primaryColor={primaryColor}
        option1Label={opt1}
        option2Label={opt2}
        customerNote={cart.customerNote}
        onCustomerNoteChange={cart.setCustomerNote}
        onOpen={() => cart.setIsOpen(true)}
        onClose={() => cart.setIsOpen(false)}
        onUpdateQuantity={cart.updateQuantity}
        onClear={cart.clearCart}
      />
    </div>
  )
}