'use client'

import { InventoryProduct } from '@/src/hooks/useInventoryManager'
import { useState, type FormEvent } from 'react'
import { Camera, ImagePlus, Package, Pencil } from 'lucide-react'
import { Switch } from '../ui/Switch'
import { Button } from '../ui/Button'
import { ResponsiveModal } from '../ui/ResponsiveModal'
import {
  getRawTotalProductStock,
  getTotalProductStock,
  resolveLowStockThreshold,
} from '@/src/modules/inventory/stock.service'
import { getStoreLabels, StoreLabelInfo } from '@/src/lib/store-labels'

interface InventoryProductCardProps {
  product: InventoryProduct
  isSelected: boolean
  isBusy: boolean
  onToggleSelect: (id: string) => void
  onToggleActive: (id: string, next: boolean) => void
  onToggleSize: (id: string, color: string, size: string) => void
  onSavePrices: (id: string, retail: number, wholesale: number) => void
}

//main

interface InventoryProductCardProps {
  product: InventoryProduct
  trackStock?: boolean
  storeInfo?: StoreLabelInfo | null
  isSelected: boolean
  isBusy: boolean
  onOpenCopyModal?: (product: InventoryProduct) => void
  onOpenImageModal?: (product: InventoryProduct) => void
  onToggleSelect: (id: string) => void
  onToggleActive: (id: string, next: boolean) => void
  onToggleTrackStock?: (id: string) => void
  onToggleSize: (id: string, color: string, size: string) => void
  onEditVariantPrice?: (
    id: string,
    color: string,
    size: string,
    priceOverride: number | null
  ) => void
  onSavePrices: (id: string, retail: number, wholesale: number) => void
  onOpenStockModal?: (product: InventoryProduct) => void
  onOpenRestockModal?: (product: InventoryProduct) => void
  onOpenAddonsModal?: (product: InventoryProduct) => void
  onOpenDetailsModal?: (product: InventoryProduct) => void
}

export function InventoryProductCard({
  product,
  trackStock = false,
  storeInfo,
  isSelected,
  isBusy,
  onOpenCopyModal,
  onOpenImageModal,
  onToggleSelect,
  onToggleActive,
  onToggleTrackStock,
  onToggleSize,
  onEditVariantPrice,
  onSavePrices,
  onOpenStockModal,
  onOpenRestockModal,
  onOpenAddonsModal,
  onOpenDetailsModal,
}: InventoryProductCardProps) {
  const { retailLabel, wholesaleLabel } = getStoreLabels(storeInfo)
  const retailShort = retailLabel.split(' ')[0]
  const wholesaleShort = wholesaleLabel.split(' ')[0]

  const [isEditingPrice, setIsEditingPrice] = useState(false)
  const [retailInput, setRetailInput] = useState(String(product.retailPrice))
  const [wholesaleInput, setWholesaleInput] = useState(
    String(product.wholesalePrice)
  )

  const productTracksStock =
    product.trackStock && (product.isInternalSupply || trackStock)
  const totalStock = productTracksStock
    ? getTotalProductStock(product.variants)
    : null
  const stockThreshold = resolveLowStockThreshold(product)
  const currentStock = productTracksStock
    ? getRawTotalProductStock(product.variants)
    : null
  const isLowStock =
    productTracksStock &&
    currentStock !== null &&
    stockThreshold !== null &&
    currentStock <= stockThreshold

  const handleSave = () => {
    const r = Math.max(0, Number(retailInput) || 0)
    const w = Math.max(0, Number(wholesaleInput) || 0)
    onSavePrices(product.id, r, w)
    setIsEditingPrice(false)
  }

  const [variantPriceTarget, setVariantPriceTarget] = useState<{
    color: string
    size: string
  } | null>(null)
  const [variantPriceInput, setVariantPriceInput] = useState('')
  const [variantPriceError, setVariantPriceError] = useState<string | null>(null)

  const handleEditVariantPrice = (
    colorName: string,
    sizeName: string,
    currentOverride: number | null
  ) => {
    if (!onEditVariantPrice) return
    setVariantPriceTarget({ color: colorName, size: sizeName })
    setVariantPriceInput(
      currentOverride !== null && currentOverride > 0
        ? String(currentOverride)
        : ''
    )
    setVariantPriceError(null)
  }

  const handleSubmitVariantPrice = (event: FormEvent) => {
    event.preventDefault()
    if (!onEditVariantPrice || !variantPriceTarget) return
    const trimmed = variantPriceInput.trim().replace(',', '.')
    const value = trimmed === '' ? 0 : Number(trimmed)
    if (!Number.isFinite(value) || value < 0) {
      setVariantPriceError('Ingresa un precio válido (0 o mayor).')
      return
    }
    onEditVariantPrice(
      product.id,
      variantPriceTarget.color,
      variantPriceTarget.size,
      value > 0 ? value : null
    )
    setVariantPriceTarget(null)
    setVariantPriceError(null)
  }

  return (
    <article
      className={`flex h-full flex-col justify-between rounded-2xl border bg-white p-3.5 shadow-2xs transition-all ${isSelected
          ? 'border-gray-900 ring-1 ring-gray-900'
          : product.isActive
            ? 'border-gray-200'
            : 'border-gray-200 bg-gray-50/75 opacity-80'
        }`}
    >
      {/* Fila superior: Checkbox + Foto + Título/Precios + Switch */}
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect(product.id)}
          aria-label={`Seleccionar ${product.name}`}
          className="mt-1 h-5 w-5 rounded border-gray-300 text-gray-900 focus:ring-gray-900 cursor-pointer"
        />

        {product.isInternalSupply ? (
          <span
            title="Insumo interno"
            className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-violet-100 bg-violet-50 text-violet-500"
          >
            <Package className="h-5 w-5" aria-hidden />
            <span className="text-[8px] font-bold uppercase tracking-wide text-violet-600">
              Insumo
            </span>
          </span>
        ) : onOpenImageModal ? (
          <button
            type="button"
            onClick={() => onOpenImageModal(product)}
            disabled={isBusy}
            aria-label={
              product.processedImage
                ? 'Cambiar foto del producto'
                : 'Agregar foto del producto'
            }
            title={product.processedImage ? 'Cambiar foto' : 'Agregar foto'}
            className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 disabled:cursor-not-allowed"
          >
            {product.processedImage ? (
              <img
                src={product.processedImage}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-br from-stone-50 to-stone-100 text-stone-400">
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span className="text-[9px] font-semibold">Sin foto</span>
              </span>
            )}
            <span className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/25" />
            <span className="absolute bottom-0.5 right-0.5 rounded-full bg-black/65 p-1 text-white">
              <Camera className="h-3 w-3" aria-hidden="true" />
            </span>
          </button>
        ) : product.processedImage ? (
          <img
            src={product.processedImage}
            alt={product.name}
            className="h-16 w-16 shrink-0 rounded-xl border border-gray-100 object-cover bg-gray-100"
          />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-gray-100 text-stone-400">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-sm font-semibold text-gray-900">
              {product.name}
            </h3>
            <Switch
              checked={product.isActive}
              disabled={isBusy}
              label={`Activar o pausar ${product.name}`}
              onChange={(next) => onToggleActive(product.id, next)}
            />
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            {product.category && (
              <span className="inline-block text-xs text-gray-500">
                {product.category}
              </span>
            )}

            {product.isInternalSupply && (
              <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                Insumo interno
              </span>
            )}

            {isLowStock && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                ⚠️ Stock bajo (≤{stockThreshold})
              </span>
            )}

            {!product.trackStock ? (
              <button
                type="button"
                disabled={isBusy || !onToggleTrackStock}
                onClick={() => onToggleTrackStock?.(product.id)}
                title="Sin control de stock · Toca para activar existencias"
                className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-semibold text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
              >
                <span>∞ Preparado</span>
              </button>
            ) : trackStock && onOpenStockModal ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onOpenStockModal(product)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    isLowStock || totalStock === 0
                      ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  <span>📦 Stock: {totalStock}</span>
                  <span className="text-[10px] opacity-75">✎</span>
                </button>
                {onToggleTrackStock && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onToggleTrackStock(product.id)}
                    title="Desactivar control de stock (platillos o bebidas preparadas)"
                    aria-label={`Desactivar control de stock de ${product.name}`}
                    className="inline-flex h-5 w-5 items-center justify-center rounded-md border border-gray-200 bg-white text-[11px] font-bold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50 cursor-pointer"
                  >
                    ∞
                  </button>
                )}
              </div>
            ) : null}

            {onOpenRestockModal && product.trackStock && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenRestockModal(product)}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
              >
                <span>＋ Reabastecer</span>
              </button>
            )}

            {onOpenCopyModal && !product.isInternalSupply && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenCopyModal(product)}
                className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer"
              >
                <span>✨ Copy IA</span>
              </button>
            )}

            {onOpenAddonsModal && !product.isInternalSupply && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenAddonsModal(product)}
                className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 transition-colors hover:bg-sky-100 cursor-pointer"
              >
                <span>
                  ＋ Extras
                  {(product.addons?.length ?? 0) > 0
                    ? ` (${product.addons?.length})`
                    : ''}
                </span>
              </button>
            )}

            {onOpenDetailsModal && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenDetailsModal(product)}
                title="Editar nombre, descripción y tipo de inventario"
                className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 text-[11px] font-bold text-gray-700 transition-colors hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>Editar</span>
              </button>
            )}
          </div>

          


          {/* Precios o Editor Inline */}
          {product.isInternalSupply ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-violet-50/70 px-2 py-1 text-xs text-violet-800">
              <span>
                Costo unitario:{' '}
                <strong>
                  {product.unitCost !== null
                    ? `$${product.unitCost.toLocaleString('es-MX', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`
                    : 'Sin registrar'}
                </strong>
              </span>
              {product.lowStockThreshold !== null && (
                <span className="text-[10px] text-violet-600">
                  · Alerta ≤ {product.lowStockThreshold}
                </span>
              )}
            </div>
          ) : !isEditingPrice ? (
            <button
              type="button"
              onClick={() => {
                setRetailInput(String(product.retailPrice))
                setWholesaleInput(String(product.wholesalePrice))
                setIsEditingPrice(true)
              }}
              className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-2 py-1 text-xs hover:bg-gray-100 cursor-pointer"
            >
              <span className="text-gray-600">
                {retailLabel}:{' '}
                <strong className="text-gray-900">${product.retailPrice}</strong>
              </span>
              <span className="text-gray-300">|</span>
              <span className="text-emerald-700">
                {wholesaleLabel}: <strong>${product.wholesalePrice}</strong>
              </span>
              <span className="ml-1 text-[11px] text-text-muted">✎</span>
            </button>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs text-gray-600">
                {retailShort}:
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={retailInput}
                  onChange={(e) => setRetailInput(e.target.value)}
                  className="h-8 w-20 rounded-lg border border-gray-300 bg-white px-2 text-xs font-semibold text-gray-900"
                />
              </label>
              <label className="flex items-center gap-1 text-xs text-emerald-700">
                {wholesaleShort}:
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={wholesaleInput}
                  onChange={(e) => setWholesaleInput(e.target.value)}
                  className="h-8 w-20 rounded-lg border border-gray-300 bg-white px-2 text-xs font-semibold text-gray-900"
                />
              </label>
              <Button size="sm" onClick={handleSave}>
                OK
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsEditingPrice(false)}
              >
                ✕
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Variantes compactas: color · talla (stock) */}
      {product.variants.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-2">
          {product.variants.map((variant) =>
            variant.sizes.map((s) => {
              const stockCount = typeof s.stock === 'number' ? s.stock : 0
              const stockLabel = productTracksStock ? ` (${stockCount})` : ''
              const priceOverride =
                typeof s.priceOverride === 'number' && s.priceOverride > 0
                  ? s.priceOverride
                  : null
              const priceLabel =
                priceOverride !== null
                  ? ` ($${priceOverride.toLocaleString('es-MX')})`
                  : ''
              const isAvailable = product.trackStock ? s.available : true

              return (
                <span
                  key={`${variant.color}-${s.size}`}
                  className="inline-flex items-center gap-1"
                >
                  <button
                    type="button"
                    disabled={!product.trackStock}
                    onClick={() => {
                      if (!product.trackStock) return
                      if (productTracksStock && onOpenStockModal) {
                        onOpenStockModal(product)
                      } else {
                        onToggleSize(product.id, variant.color, s.size)
                      }
                    }}
                    title={
                      productTracksStock
                        ? `${variant.color} · ${s.size} · ${stockCount} pzas`
                        : `${variant.color} · ${s.size}`
                    }
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                      product.trackStock ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isAvailable
                        ? 'border-transparent bg-surface-subtle text-text-primary hover:bg-border'
                        : 'border-border bg-surface-elevated text-text-muted line-through'
                    }`}
                  >
                    <span className="font-semibold">{variant.color}</span>
                    <span aria-hidden className="text-text-muted">
                      ·
                    </span>
                    <span>
                      {s.size}
                      {priceLabel}
                      {stockLabel}
                    </span>
                  </button>
                  {onEditVariantPrice && !product.isInternalSupply && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleEditVariantPrice(
                          variant.color,
                          s.size,
                          priceOverride
                        )
                      }
                      title={`Editar precio de ${variant.color} · ${s.size}`}
                      aria-label={`Editar precio de ${variant.color} · ${s.size}`}
                      className="inline-flex h-6 items-center justify-center rounded-md border border-gray-200 bg-white px-1.5 text-[10px] font-bold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      $
                    </button>
                  )}
                </span>
              )
            })
          )}
        </div>
      )}

      {variantPriceTarget && (
        <ResponsiveModal
          onClose={() => {
            setVariantPriceTarget(null)
            setVariantPriceError(null)
          }}
          ariaLabelledBy={`variant-price-title-${product.id}`}
          size="sm"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
            <div className="min-w-0">
              <h3
                id={`variant-price-title-${product.id}`}
                className="truncate text-sm font-extrabold text-text-primary"
              >
                Precio de variante
              </h3>
              <p className="mt-0.5 truncate text-[11px] text-text-muted">
                {product.name} · {variantPriceTarget.color} ·{' '}
                {variantPriceTarget.size}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setVariantPriceTarget(null)
                setVariantPriceError(null)
              }}
              aria-label="Cerrar"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-xs font-bold text-text-muted hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>

          <form
            onSubmit={handleSubmitVariantPrice}
            className="mt-4 space-y-3 overflow-y-auto"
          >
            <div>
              <label
                htmlFor={`variant-price-input-${product.id}`}
                className="mb-1 block text-xs font-bold text-text-primary"
              >
                Precio personalizado (MXN)
              </label>
              <input
                id={`variant-price-input-${product.id}`}
                type="text"
                inputMode="decimal"
                autoFocus
                value={variantPriceInput}
                onChange={(event) => {
                  setVariantPriceInput(event.target.value)
                  if (variantPriceError) setVariantPriceError(null)
                }}
                placeholder={`Precio general ($${product.retailPrice})`}
                aria-invalid={Boolean(variantPriceError)}
                aria-describedby={
                  variantPriceError
                    ? `variant-price-error-${product.id}`
                    : `variant-price-help-${product.id}`
                }
                className="h-10 w-full rounded-xl border border-border-strong bg-surface-elevated px-3 text-sm font-semibold text-text-primary placeholder:text-text-muted focus:border-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              />
              {variantPriceError ? (
                <p
                  id={`variant-price-error-${product.id}`}
                  role="alert"
                  className="mt-1 text-xs font-medium text-status-danger"
                >
                  {variantPriceError}
                </p>
              ) : (
                <p
                  id={`variant-price-help-${product.id}`}
                  className="mt-1 text-[11px] text-text-muted"
                >
                  Déjalo vacío o en 0 para usar el precio general ($
                  {product.retailPrice}).
                </p>
              )}
            </div>

            <div className="flex gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => {
                  setVariantPriceTarget(null)
                  setVariantPriceError(null)
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" className="flex-1">
                Guardar precio
              </Button>
            </div>
          </form>
        </ResponsiveModal>
      )}
    </article>
  )
}