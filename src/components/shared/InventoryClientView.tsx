'use client'

import { SocialCopyModal } from '@/src/modules/social-copy/SocialCopyModal'

import { StoryFlyerModal } from '@/src/modules/story-flyer/StoryFlyerModal'
import { FlyerStoreInfo } from '@/src/modules/story-flyer/flyer.generator'
import { getStoreLabels, StoreLabelInfo } from '@/src/lib/store-labels'

import { InventoryProduct, useInventoryManager } from '@/src/hooks/useInventoryManager'
import type { StatusFilter } from '@/src/modules/inventory/inventory.types'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Button } from '../ui/Button'
import { InventoryProductCard } from './InventoryProductCard'
import { BulkActionBar } from './BulkActionBar'
import { PaginationBar } from './PaginationBar'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { QuickStockModal } from '@/src/modules/inventory/QuickStockModal'
import { RestockModal } from '@/src/modules/inventory/RestockModal'
import { ProductSupplyFormModal } from '@/src/modules/inventory/ProductSupplyFormModal'
import { ProductAddonsModal } from '@/src/modules/inventory/ProductAddonsModal'
import { EditProductDetailsModal } from '@/src/modules/inventory/EditProductDetailsModal'
import { UpdateProductImageModal } from './UpdateProductImageModal'
import { MenuBulkImportButton } from '@/src/modules/products/components/MenuBulkImportButton'

const FILTER_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'PUBLIC', label: 'Venta al público' },
  { value: 'INTERNAL', label: 'Insumos internos' },
  { value: 'LOW_STOCK', label: 'Stock bajo' },
]

const PAGE_SIZE_OPTIONS = [
  { value: 6, label: '6 · Compacto' },
  { value: 12, label: '12 · Normal' },
  { value: 24, label: '24 · Amplio' },
]

const SEARCH_DEBOUNCE_MS = 350

interface InventoryClientViewProps {
  initialProducts: InventoryProduct[]
  totalItems: number
  page: number
  pageSize: number
  filters: {
    q: string
    category: string
    tab: StatusFilter
  }
  categories: string[]
  trackStock?: boolean
  openCashShiftId?: string | null
  canUpload?: boolean
  storeInfo?: (FlyerStoreInfo & StoreLabelInfo) | null
}

export function InventoryClientView({
  initialProducts,
  totalItems,
  page,
  pageSize,
  filters,
  categories,
  trackStock = false,
  openCashShiftId = null,
  canUpload = false,
  storeInfo,
}: InventoryClientViewProps) {
  const { itemSingular, itemPlural } = getStoreLabels(storeInfo)
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [searchInput, setSearchInput] = useState(filters.q)
  const [stockTarget, setStockTarget] = useState<InventoryProduct | null>(null)
  const [restockTarget, setRestockTarget] = useState<InventoryProduct | null>(null)
  const [imageTarget, setImageTarget] = useState<InventoryProduct | null>(null)
  const [addonsTarget, setAddonsTarget] = useState<InventoryProduct | null>(null)
  const [detailsTarget, setDetailsTarget] = useState<InventoryProduct | null>(
    null
  )
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const [isFlyerModalOpen, setIsFlyerModalOpen] = useState(false)

  const updateUrl = useCallback(
    (
      updates: Record<string, string | null>,
      options?: { replace?: boolean }
    ) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') {
          params.delete(key)
        } else {
          params.set(key, value)
        }
      }
      // Cualquier cambio de búsqueda/filtro/tamaño reinicia la paginación.
      params.delete('page')
      const query = params.toString()
      const href = query ? `${pathname}?${query}` : pathname
      if (options?.replace) {
        router.replace(href, { scroll: false })
      } else {
        router.push(href, { scroll: false })
      }
    },
    [pathname, router, searchParams]
  )

  // Mantiene el input sincronizado con la URL (atrás/adelante o enlaces).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setSearchInput(filters.q)
  }, [filters.q])
  /* eslint-enable react-hooks/set-state-in-effect */

  // Búsqueda con debounce en la URL para consultar todo el catálogo.
  useEffect(() => {
    const normalized = searchInput.trim()
    if (normalized === filters.q) return
    const timeout = window.setTimeout(() => {
      updateUrl({ q: normalized || null }, { replace: true })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timeout)
  }, [searchInput, filters.q, updateUrl])

  const {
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
  } = useInventoryManager(initialProducts)

  const selectedProducts = useMemo(
    () =>
      selectedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is InventoryProduct => Boolean(p)),
    [products, selectedIds]
  )

  const [copyTarget, setCopyTarget] = useState<InventoryProduct | null>(null)
  const flyerEligibleProducts = useMemo(
    () => selectedProducts.filter((product) => !product.isInternalSupply),
    [selectedProducts]
  )
  const hasActiveFilters = Boolean(
    filters.q || filters.category || filters.tab !== 'ALL'
  )

  return (
    <div className="flex flex-col gap-3.5">
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800"
        >
          <span>✅ {notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Cerrar aviso"
            className="shrink-0 cursor-pointer text-status-success hover:text-emerald-800"
          >
            ✕
          </button>
        </div>
      )}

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
            className="shrink-0 cursor-pointer text-status-danger hover:text-red-800"
          >
            ✕
          </button>
        </div>
      )}

      {/* Toolbar principal: IA como experiencia primaria, secundarios agrupados */}
      {canUpload && (
        <div className="flex w-full justify-end">
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Link
              href="/nuevo"
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 sm:w-auto sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">Subir producto con IA</span>
            </Link>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <MenuBulkImportButton />
              <Button
                type="button"
                variant="outline"
                size="md"
                className="h-10 w-full justify-center whitespace-nowrap px-2.5 text-xs sm:w-auto sm:px-4 sm:text-sm"
                onClick={() => setIsCreateOpen(true)}
              >
                Manual / Insumo
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Buscador y Filtros (sticky y accesibles) */}
      <div className="sticky top-14 z-20 -mx-1 flex flex-col gap-3 rounded-2xl border border-gray-200/80 bg-gray-50/95 px-3 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-gray-50/85 lg:top-0 lg:flex-row lg:items-center lg:justify-between">
        <input
          type="search"
          placeholder={`Buscar ${itemSingular} o categoría...`}
          aria-label={`Buscar ${itemSingular} o categoría`}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none lg:max-w-md lg:flex-1"
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                aria-pressed={filters.tab === tab.value}
                onClick={() =>
                  updateUrl({
                    tab: tab.value === 'ALL' ? null : tab.value,
                  })
                }
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filters.tab === tab.value
                    ? 'bg-gray-900 text-white'
                    : 'border border-gray-200 bg-white text-gray-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {categories.length > 0 && (
            <select
              value={filters.category || 'ALL'}
              onChange={(e) =>
                updateUrl({
                  category: e.target.value === 'ALL' ? null : e.target.value,
                })
              }
              aria-label="Filtrar por categoría"
              className="h-[34px] max-w-[180px] cursor-pointer truncate rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 focus:border-gray-900 focus:outline-none sm:max-w-[240px]"
            >
              <option value="ALL">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          )}

          <select
            value={String(pageSize)}
            onChange={(e) =>
              updateUrl({
                limit: e.target.value === '12' ? null : e.target.value,
              })
            }
            aria-label="Elementos por página"
            className="h-[34px] cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 focus:border-gray-900 focus:outline-none"
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option.value} value={String(option.value)}>
                {option.label}
              </option>
            ))}
          </select>

          <span className="text-xs text-gray-500">
            {totalItems} {totalItems === 1 ? itemSingular : itemPlural}
          </span>
        </div>
      </div>

      {/* Lista de Modelos */}
      {products.length === 0 ? (
        <div className="mt-2 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-gray-700">
            {hasActiveFilters
              ? `Ningún ${itemSingular} coincide con tu búsqueda`
              : `Aún no tienes ${itemPlural} en tu catálogo`}
          </p>
          {hasActiveFilters ? (
            <div className="mt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchInput('')
                  updateUrl({ q: null, category: null, tab: null })
                }}
              >
                Limpiar filtros
              </Button>
            </div>
          ) : (
            <Link href="/nuevo" className="mt-4 inline-block">
              <Button size="md">+ Subir mi primer {itemSingular} con IA</Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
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
              onOpenRestockModal={setRestockTarget}
              onOpenCopyModal={setCopyTarget}
              onOpenImageModal={setImageTarget}
              onOpenAddonsModal={setAddonsTarget}
              onOpenDetailsModal={setDetailsTarget}
            />
          ))}
        </div>
      )}

      <PaginationBar page={page} pageSize={pageSize} totalItems={totalItems} />

      <BulkActionBar
        selectedCount={selectedIds.length}
        itemSingular={itemSingular}
        itemPlural={itemPlural}
        isPending={isBulkPending}
        onClear={clearSelection}
        onExecute={executeBulkAction}
        onCreateFlyer={
          storeInfo && flyerEligibleProducts.length > 0
            ? () => setIsFlyerModalOpen(true)
            : undefined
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

      {detailsTarget && (
        <EditProductDetailsModal
          productId={detailsTarget.id}
          productName={detailsTarget.name}
          initialDescription={detailsTarget.description}
          initialTrackStock={detailsTarget.trackStock}
          onClose={() => setDetailsTarget(null)}
          onSaved={(details) => {
            handleProductDetailsUpdated(detailsTarget.id, details)
            setNotice(
              details.trackStock !== detailsTarget.trackStock
                ? details.trackStock
                  ? 'Producto actualizado: ahora controla stock.'
                  : 'Producto actualizado: preparado / sin control de stock.'
                : 'Producto actualizado correctamente.'
            )
          }}
        />
      )}

      {addonsTarget && (
        <ProductAddonsModal
          productId={addonsTarget.id}
          productName={addonsTarget.name}
          initialAddons={addonsTarget.addons ?? []}
          onClose={() => setAddonsTarget(null)}
          onSaved={(addons) => handleAddonsUpdated(addonsTarget.id, addons)}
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

      {isFlyerModalOpen && storeInfo && flyerEligibleProducts.length > 0 && (
        <StoryFlyerModal
          store={storeInfo}
          products={flyerEligibleProducts}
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

      {restockTarget && (
        <RestockModal
          product={{
            id: restockTarget.id,
            name: restockTarget.name,
            isInternalSupply: restockTarget.isInternalSupply,
            unitCost: restockTarget.unitCost,
            variants: restockTarget.variants,
          }}
          openCashShiftId={openCashShiftId}
          onClose={() => setRestockTarget(null)}
          onSuccess={(message) => setNotice(message)}
        />
      )}

      {isCreateOpen && (
        <ProductSupplyFormModal
          openCashShiftId={openCashShiftId}
          onClose={() => setIsCreateOpen(false)}
          onSuccess={(message) => setNotice(message)}
        />
      )}
    </div>
  )
}
