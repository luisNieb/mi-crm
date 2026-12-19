'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, X } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import { uploadProductPhoto } from '@/src/lib/cloudinary-upload'
import { useImageStudio } from '@/src/hooks/useImageStudio'
import { usePreviewImageFallback } from '@/src/hooks/usePreviewImageFallback'
import {
  AddonEditorList,
  toAddonPayload,
  type EditableAddon,
} from '@/src/modules/products/components/AddonEditorList'
import { createInventoryItemAction } from './inventory.actions'

interface ProductSupplyFormModalProps {
  openCashShiftId: string | null
  onClose: () => void
  onSuccess?: (message: string) => void
}

function parseNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function formatMoney(value: number): string {
  return `$${value.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function friendlySaveError(error: unknown): string {
  const fallback =
    'No se pudo guardar el producto o insumo. Revisa tu conexión e intenta de nuevo.'
  const raw = error instanceof Error ? error.message.trim() : ''
  if (!raw) return fallback

  const looksTechnical =
    raw.startsWith('{') ||
    raw.startsWith('[') ||
    /cloudinary|fetch failed|failed to fetch|load failed|network|ECONNRESET|ETIMEDOUT|timeout|AbortError|status \d{3}/i.test(
      raw
    )

  return looksTechnical ? fallback : raw
}

export function ProductSupplyFormModal({
  openCashShiftId,
  onClose,
  onSuccess,
}: ProductSupplyFormModalProps) {
  const router = useRouter()
  const [mode, setMode] = useState<'PUBLIC' | 'INTERNAL'>('PUBLIC')
  const isInternalSupply = mode === 'INTERNAL'

  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [retailPrice, setRetailPrice] = useState('')
  const [wholesalePrice, setWholesalePrice] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [removeBg, setRemoveBg] = useState(true)
  const imageStudio = useImageStudio()
  const { src: previewUrl, handleError: advancePreviewFallback } =
    usePreviewImageFallback(
      imageStudio.activePreviewUrl,
      imageStudio.originalPreviewUrl
    )
  const handlePreviewError = () => {
    console.error('[CUTOUT_PREVIEW_ERROR]', previewUrl)
    advancePreviewFallback(previewUrl)
  }
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [trackStock, setTrackStock] = useState(true)
  const [lowStockThreshold, setLowStockThreshold] = useState('3')
  const [initialStock, setInitialStock] = useState('')
  const [initialTotalCost, setInitialTotalCost] = useState('')
  const [deductInitialCostFromCash, setDeductInitialCostFromCash] = useState(false)
  const [addons, setAddons] = useState<EditableAddon[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const parsedInitialStock = parseNumber(initialStock)
  const parsedInitialCost = parseNumber(initialTotalCost)
  const initialUnitCost = useMemo(() => {
    if (
      parsedInitialStock === null ||
      parsedInitialStock <= 0 ||
      parsedInitialCost === null ||
      parsedInitialCost < 0
    ) {
      return null
    }
    return parsedInitialCost / parsedInitialStock
  }, [parsedInitialCost, parsedInitialStock])

  const clearSelectedImage = () => {
    setImageFile(null)
    imageStudio.clear()
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen válido.')
      return
    }
    setImageFile(file)
    setError(null)
    void imageStudio.prepare(file, removeBg)
  }

  const handleToggleRemoveBg = (next: boolean) => {
    setRemoveBg(next)
    setError(null)
    if (imageFile) {
      void imageStudio.prepare(imageFile, next)
    }
  }

  const handleModeChange = (nextMode: 'PUBLIC' | 'INTERNAL') => {
    setMode(nextMode)
    setError(null)
    if (nextMode === 'INTERNAL') {
      clearSelectedImage()
      setTrackStock(true)
      setLowStockThreshold((current) =>
        current === '' || current === '3' ? '5' : current
      )
    } else if (!lowStockThreshold) {
      setLowStockThreshold('3')
    }
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isSubmitting || imageStudio.isPreparing) return
    setError(null)

    if (!name.trim()) {
      setError('Escribe el nombre del producto o insumo.')
      return
    }

    let retailValue = 0
    let wholesaleValue = 0
    if (!isInternalSupply) {
      const retail = parseNumber(retailPrice)
      if (retail === null || retail < 0) {
        setError('Ingresa un precio de venta válido.')
        return
      }
      const wholesale =
        wholesalePrice.trim() === '' ? 0 : parseNumber(wholesalePrice)
      if (wholesale === null || wholesale < 0) {
        setError('Ingresa un precio de mayoreo válido.')
        return
      }
      retailValue = retail
      wholesaleValue = wholesale
    }

    const stock = trackStock
      ? parseNumber(initialStock) ?? 0
      : 0
    if (!Number.isInteger(stock) || stock < 0) {
      setError('La cantidad inicial debe ser un número entero mayor o igual a 0.')
      return
    }

    const cost =
      initialTotalCost.trim() === '' ? undefined : parseNumber(initialTotalCost)
    if (cost !== undefined && (cost === null || cost < 0)) {
      setError('Ingresa un costo inicial válido.')
      return
    }
    if (cost != null && cost > 0 && stock <= 0) {
      setError('Indica una cantidad inicial mayor a 0 para registrar la inversión.')
      return
    }

    let thresholdValue: number | null = null
    if (lowStockThreshold.trim() !== '') {
      const parsedThreshold = parseNumber(lowStockThreshold)
      if (
        parsedThreshold === null ||
        !Number.isInteger(parsedThreshold) ||
        parsedThreshold < 0
      ) {
        setError('El umbral de stock bajo debe ser un entero mayor o igual a 0.')
        return
      }
      thresholdValue = parsedThreshold
    }

    if (deductInitialCostFromCash && !openCashShiftId) {
      setError('No hay un turno de caja abierto para descontar la compra inicial.')
      return
    }

    let addonsPayload: Array<{
      name: string
      price: number
      isAvailable: boolean
    }> = []
    if (!isInternalSupply) {
      const parsedAddons = toAddonPayload(addons)
      if (!parsedAddons.ok) {
        setError(parsedAddons.error)
        return
      }
      addonsPayload = parsedAddons.addons
    }

    setIsSubmitting(true)
    try {
      let originalImage: string | null = null
      let processedImage: string | null = null

      if (imageFile && !isInternalSupply) {
        if (!imageStudio.prepared) {
          setError('Espera a que termine de procesarse la foto seleccionada.')
          return
        }
        const useCutout = Boolean(
          imageStudio.showCutout &&
            imageStudio.prepared.hasTransparentBg &&
            imageStudio.prepared.cutoutBlob
        )
        const preparedToUpload = useCutout
          ? imageStudio.prepared
          : {
              ...imageStudio.prepared,
              cutoutBlob: null,
              hasTransparentBg: false,
            }
        const uploaded = await uploadProductPhoto(preparedToUpload)
        originalImage = uploaded.originalImage
        processedImage = uploaded.processedImage
      }

      const result = await createInventoryItemAction({
        name: name.trim(),
        category: category.trim() || null,
        description: description.trim() || null,
        isInternalSupply,
        retailPrice: isInternalSupply ? 0 : retailValue,
        wholesalePrice: isInternalSupply ? 0 : wholesaleValue,
        originalImage,
        processedImage,
        trackStock,
        lowStockThreshold: thresholdValue,
        initialStock: stock,
        initialTotalCost: cost ?? undefined,
        deductInitialCostFromCash: Boolean(
          deductInitialCostFromCash && cost && cost > 0
        ),
        addons: addonsPayload,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      onSuccess?.(
        isInternalSupply
          ? `Insumo interno "${name.trim()}" agregado al inventario.`
          : `Producto "${name.trim()}" creado correctamente.`
      )
      router.refresh()
      onClose()
    } catch (err) {
      setError(friendlySaveError(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ResponsiveModal
      onClose={onClose}
      preventClose={isSubmitting}
      ariaLabelledBy="product-supply-form-title"
      size="lg"
    >
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
        <div>
          <h3
            id="product-supply-form-title"
            className="text-sm font-extrabold text-gray-900"
          >
            Nuevo producto o insumo
          </h3>
            <p className="mt-0.5 text-[11px] text-gray-500">
              Registra un artículo para venta o un consumible de uso interno.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar"
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <form
          className="mt-4 flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5"
          onSubmit={handleSubmit}
        >
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => handleModeChange('PUBLIC')}
              className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === 'PUBLIC'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Producto de venta
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('INTERNAL')}
              className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === 'INTERNAL'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Insumo / Uso interno
            </button>
          </div>

          {isInternalSupply && (
            <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-medium text-indigo-800">
              No visible en el catálogo ni en el punto de venta. Ideal para
              papelería, vasos, tapas, bolsas, empaques y limpieza.
            </p>
          )}

          <div>
            <label
              htmlFor="item-name"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Nombre
            </label>
            <input
              id="item-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={
                isInternalSupply ? 'Ej. Vasos 12 oz, bolsas kraft...' : 'Ej. Playera básica'
              }
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div
            className={
              isInternalSupply
                ? 'w-full'
                : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
            }
          >
            <div className="w-full">
              <label
                htmlFor="item-category"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Categoría (opcional)
              </label>
              <input
                id="item-category"
                type="text"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder={isInternalSupply ? 'Ej. Empaques' : 'Ej. Playeras'}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
              />
            </div>

            {!isInternalSupply && (
              <div>
                <span className="mb-1 block text-[11px] font-semibold text-gray-600">
                  Imagen (opcional)
                </span>
                <input
                  ref={imageInputRef}
                  id="item-image"
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                />

                {imageFile ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex min-h-10 items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-1.5">
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
                        {previewUrl && (
                          <img
                            key={previewUrl}
                            src={previewUrl}
                            alt="Vista previa de la foto"
                            onError={handlePreviewError}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold text-gray-800">
                          {imageFile.name}
                        </p>
                        <p className="text-[10px] text-text-muted">
                          {imageStudio.isPreparing
                            ? `Mejorando imagen y recortando fondo... ${imageStudio.progress}%`
                            : 'Foto lista para subir'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={isSubmitting || imageStudio.isPreparing}
                        className="shrink-0 cursor-pointer rounded-lg border border-gray-200 bg-white px-2 py-1 text-[10px] font-bold text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50"
                      >
                        Cambiar
                      </button>
                      <button
                        type="button"
                        onClick={clearSelectedImage}
                        disabled={isSubmitting}
                        aria-label="Quitar foto"
                        title="Quitar foto"
                        className="shrink-0 cursor-pointer rounded-lg p-1.5 text-text-muted transition-colors hover:bg-red-50 hover:text-status-danger disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>

                    {imageStudio.isPreparing && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className="h-full rounded-full bg-gray-900 transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, imageStudio.progress))}%`,
                          }}
                        />
                      </div>
                    )}

                    {imageStudio.cutoutPreviewUrl && (
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => imageStudio.setShowCutout(true)}
                          disabled={isSubmitting}
                          className={`rounded-lg px-1.5 py-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                            imageStudio.showCutout
                              ? 'bg-white text-gray-900 shadow-sm'
                              : 'text-gray-500 hover:text-gray-800'
                          }`}
                        >
                          Con fondo recortado
                        </button>
                        <button
                          type="button"
                          onClick={() => imageStudio.setShowCutout(false)}
                          disabled={isSubmitting}
                          className={`rounded-lg px-1.5 py-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                            !imageStudio.showCutout
                              ? 'bg-white text-gray-900 shadow-sm'
                              : 'text-gray-500 hover:text-gray-800'
                          }`}
                        >
                          Usar foto original
                        </button>
                      </div>
                    )}

                    {imageStudio.warning && (
                      <p className="rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-800">
                        {imageStudio.warning}
                      </p>
                    )}
                    {imageStudio.error && (
                      <p className="rounded-lg bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600">
                        {imageStudio.error}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={isSubmitting}
                    className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-600 transition-colors hover:border-gray-900 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="truncate">Seleccionar foto</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!isInternalSupply && (
            <label className="flex cursor-pointer select-none items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
              <input
                type="checkbox"
                checked={removeBg}
                disabled={isSubmitting || imageStudio.isPreparing}
                onChange={(event) => handleToggleRemoveBg(event.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-gray-900"
              />
              <span>Quitar fondo automáticamente</span>
            </label>
          )}

          {!isInternalSupply ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="item-retail-price"
                  className="mb-1 block text-[11px] font-semibold text-gray-600"
                >
                  Precio de venta ($)
                </label>
                <input
                  id="item-retail-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={retailPrice}
                  onChange={(event) => setRetailPrice(event.target.value)}
                  placeholder="0.00"
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="item-wholesale-price"
                  className="mb-1 block text-[11px] font-semibold text-gray-600"
                >
                  Precio mayoreo ($, opcional)
                </label>
                <input
                  id="item-wholesale-price"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={wholesalePrice}
                  onChange={(event) => setWholesalePrice(event.target.value)}
                  placeholder="0.00"
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
                <span className="block font-semibold text-gray-500">
                  Precio de venta
                </span>
                <span className="font-bold text-gray-700">No aplica ($0.00)</span>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
                <span className="block font-semibold text-gray-500">
                  Visibilidad
                </span>
                <span className="font-bold text-gray-700">Solo inventario</span>
              </div>
            </div>
          )}

          {!isInternalSupply && (
            <AddonEditorList
              addons={addons}
              onChange={setAddons}
              disabled={isSubmitting}
            />
          )}

          <div>
            <label
              htmlFor="item-description"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Descripción (opcional)
            </label>
            <input
              id="item-description"
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Detalle breve del producto o insumo"
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-gray-900">
                  Control de existencias y alerta de stock bajo
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500">
                  Descuenta automáticamente al vender o consumir.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={trackStock}
                aria-label="Controlar existencias"
                onClick={() => setTrackStock((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  trackStock ? 'bg-emerald-600' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    trackStock ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {trackStock && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="item-threshold"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Alerta de stock bajo (≤)
                  </label>
                  <input
                    id="item-threshold"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={lowStockThreshold}
                    onChange={(event) =>
                      setLowStockThreshold(event.target.value)
                    }
                    placeholder="5"
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="item-initial-stock"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Cantidad inicial
                  </label>
                  <input
                    id="item-initial-stock"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={initialStock}
                    onChange={(event) => setInitialStock(event.target.value)}
                    placeholder="0"
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {trackStock && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="item-initial-cost"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Inversión inicial total ($)
                  </label>
                  <input
                    id="item-initial-cost"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={initialTotalCost}
                    onChange={(event) =>
                      setInitialTotalCost(event.target.value)
                    }
                    placeholder="0.00"
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus:outline-none"
                  />
                </div>
                <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs">
                  <span className="block text-[10px] font-semibold text-gray-500">
                    Costo unitario calculado
                  </span>
                  <span className="font-extrabold text-gray-900">
                    {initialUnitCost !== null
                      ? formatMoney(initialUnitCost)
                      : '—'}
                  </span>
                </div>
              </div>
            )}

            {trackStock && (
              <label
                className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2 text-[11px] ${
                  openCashShiftId
                    ? 'cursor-pointer border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-gray-200 bg-white text-gray-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={deductInitialCostFromCash}
                  disabled={!openCashShiftId || isSubmitting}
                  onChange={(event) =>
                    setDeductInitialCostFromCash(event.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-gray-900 cursor-pointer disabled:cursor-not-allowed"
                />
                <span>
                  <span className="block font-bold">
                    Descontar compra inicial de la caja abierta actual
                  </span>
                  <span className="mt-0.5 block text-[10px] opacity-80">
                    {openCashShiftId
                      ? 'Se registrará una salida de efectivo en el turno abierto.'
                      : 'No hay un turno de caja abierto en este momento.'}
                  </span>
                </span>
              </label>
            )}
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
              isLoading={isSubmitting}
              disabled={imageStudio.isPreparing}
            >
              Guardar
            </Button>
          </div>
        </form>
    </ResponsiveModal>
  )
}
