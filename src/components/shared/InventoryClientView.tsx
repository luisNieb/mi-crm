'use client'

import { SocialCopyModal } from '@/src/modules/social-copy/SocialCopyModal'

import { StoryFlyerModal } from '@/src/modules/story-flyer/StoryFlyerModal'
import { FlyerStoreInfo } from '@/src/modules/story-flyer/flyer.generator'
import { getStoreLabels, StoreLabelInfo } from '@/src/lib/store-labels'

import { InventoryProduct, StatusFilter, useInventoryManager } from '@/src/hooks/useInventoryManager';
import Link from 'next/link'
import { Button } from '../ui/Button';
import { InventoryProductCard } from './InventoryProductCard';
import { BulkActionBar } from './BulkActionBar';
import { useMemo, useState } from 'react';
import { QuickStockModal } from '@/src/modules/inventory/QuickStockModal';
import { UpdateProductImageModal } from './UpdateProductImageModal';


const FILTER_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ACTIVE', label: 'Activos' },
  { value: 'INACTIVE', label: 'Pausados' },
]



interface InventoryClientViewProps {
  initialProducts: InventoryProduct[]
  trackStock?: boolean
  storeInfo?: (FlyerStoreInfo & StoreLabelInfo) | null
}

export function InventoryClientView({
  initialProducts,
  trackStock = false,
  storeInfo
}: InventoryClientViewProps) {
  const { itemSingular, itemPlural } = getStoreLabels(storeInfo)
  const [stockTarget, setStockTarget] = useState<InventoryProduct | null>(null)
  const [imageTarget, setImageTarget] = useState<InventoryProduct | null>(null)

  const [isFlyerModalOpen, setIsFlyerModalOpen] = useState(false)

  const {
    products,
    filteredProducts,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    categories,
    selectedIds,
    toggleSelect,
    clearSelection,
    busyProductId,
    isBulkPending,
    error,
    clearError,
    handleToggleActive,
    handleToggleTrackStock,
    handleToggleSize,
    handleUpdateVariantPrice,
    handleUpdatePrices,
    handleImageUpdated,
    executeBulkAction,
  } = useInventoryManager(initialProducts)

  const selectedProducts = useMemo(
    () =>
      selectedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is InventoryProduct => Boolean(p)),
    [products, selectedIds]
  )

  const [copyTarget, setCopyTarget] = useState<InventoryProduct | null>(null)

  return (
    <div className="flex flex-col gap-3.5">
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={clearError}
            aria-label="Cerrar aviso"
            className="shrink-0 cursor-pointer text-red-500 hover:text-red-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Buscador y Filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <input
          type="search"
          placeholder={`Buscar ${itemSingular} o categoría...`}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none lg:max-w-md lg:flex-1"
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1.5">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${statusFilter === tab.value
                  ? 'bg-gray-900 text-white'
                  : 'bg-white text-gray-600 border border-gray-200'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoría"
              className="h-[34px] max-w-[180px] cursor-pointer truncate rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 focus:border-gray-900 focus:outline-none"
            >
              <option value="ALL">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          )}

          <span className="text-xs text-gray-500">
            {filteredProducts.length} de {products.length}
          </span>
        </div>
      </div>

      {/* Lista de Modelos */}
      {filteredProducts.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-gray-700">
            {products.length === 0
              ? `Aún no tienes ${itemPlural} en tu catálogo`
              : `Ningún ${itemSingular} coincide con tu búsqueda`}
          </p>
          {products.length === 0 && (
            <Link href="/nuevo" className="mt-4 inline-block">
              <Button size="md">+ Subir mi primer {itemSingular} con IA</Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {filteredProducts.map((product) => (
            <InventoryProductCard
              key={product.id}
              product={product}
              trackStock={trackStock}
              storeInfo={storeInfo}
              isSelected={selectedIds.includes(product.id)}
              isBusy={busyProductId === product.id}
              onToggleSelect={toggleSelect}
              onToggleActive={handleToggleActive}
              onToggleTrackStock={handleToggleTrackStock}
              onToggleSize={handleToggleSize}
              onEditVariantPrice={handleUpdateVariantPrice}
              onSavePrices={handleUpdatePrices}
              onOpenStockModal={setStockTarget}
              onOpenCopyModal={setCopyTarget}
              onOpenImageModal={setImageTarget}
            />
          ))}
        </div>
      )}

      <BulkActionBar
        selectedCount={selectedIds.length}
        itemSingular={itemSingular}
        itemPlural={itemPlural}
        isPending={isBulkPending}
        onClear={clearSelection}
        onExecute={executeBulkAction}
        onCreateFlyer={
          storeInfo ? () => setIsFlyerModalOpen(true) : undefined
        }
      />

      {/* Modal para cambiar la foto del producto */}
      {imageTarget && (
        <UpdateProductImageModal
          productId={imageTarget.id}
          productName={imageTarget.name}
          currentImageUrl={imageTarget.processedImage}
          currentSecondaryImageUrl={imageTarget.secondaryImageUrl}
          onClose={() => setImageTarget(null)}
          onSaved={(imageUrl, secondaryImageUrl) => {
            handleImageUpdated(imageTarget.id, imageUrl, secondaryImageUrl)
            setImageTarget((prev) =>
              prev
                ? {
                    ...prev,
                    processedImage: imageUrl,
                    secondaryImageUrl,
                  }
                : prev
            )
          }}
        />
      )}

      {/* Modal copyTarget */}
      {copyTarget && (
        <SocialCopyModal
          productId={copyTarget.id}
          productName={copyTarget.name}
          productImage={copyTarget.processedImage}
          onClose={() => setCopyTarget(null)}
        />
      )}

      {isFlyerModalOpen && storeInfo && selectedProducts.length > 0 && (
        <StoryFlyerModal
          store={storeInfo}
          products={selectedProducts}
          onClose={() => setIsFlyerModalOpen(false)}
        />
      )}

      {/* Modal rápido de existencias (solo se monta al abrir un modelo) */}
      {stockTarget && (
        <QuickStockModal
          productId={stockTarget.id}
          productName={stockTarget.name}
          initialVariants={stockTarget.variants}
          storeInfo={storeInfo}
          onClose={() => setStockTarget(null)}
        />
      )}
    </div>
  )
}