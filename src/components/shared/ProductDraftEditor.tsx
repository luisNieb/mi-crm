'use client'

import { useRef, useState } from 'react'
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { ColorVariant, ParsedProduct } from '@/src/types/catalog'
import { colorNameToHex, ensureHex } from '@/src/lib/color-hex'
import {
  allowsEmptyVariants,
  createDefaultVariant,
  missingVariantMessage,
} from '@/src/lib/product-variants'
import { Input } from '@/src/components/ui/Input'
import { Button } from '@/src/components/ui/Button'
import { Chip } from '@/src/components/ui/Chip'
import { getStoreLabels, StoreLabelInfo } from '@/src/lib/store-labels'
import { usePreviewImageFallback } from '@/src/hooks/usePreviewImageFallback'
import {
  AddonEditorList,
  createEditableAddon,
  toAddonPayload,
  type EditableAddon,
} from '@/src/modules/products/components/AddonEditorList'

/**
 * Limpia la captura de un precio: acepta solo dígitos y un punto decimal, y
 * elimina ceros a la izquierda (`033` → `33`) sin romper `0` ni `0.50`.
 */
function sanitizePriceInput(raw: string): string {
  const cleaned = raw.replace(/,/g, '.').replace(/[^\d.]/g, '')
  if (!cleaned) return ''

  const [integerPart = '', ...decimalParts] = cleaned.split('.')
  const integer = integerPart.replace(/^0+(?=\d)/, '')
  if (!cleaned.includes('.')) return integer

  const decimals = decimalParts.join('')
  return `${integer || '0'}.${decimals}`
}

function toPriceValue(input: string): number {
  if (!input) return 0
  const parsed = Number(input)
  return Number.isFinite(parsed) ? parsed : 0
}

function priceToInput(value: number): string {
  return value > 0 ? String(value) : ''
}

interface ProductDraftEditorProps {
  imageUrl: string
  originalImageUrl?: string | null
  cutoutFallbackImageUrl?: string | null
  hasCutoutImage?: boolean
  useOriginalImage?: boolean
  onToggleImageVariant?: (useOriginal: boolean) => void
  secondaryPreviewUrl?: string | null
  secondaryImageUrl?: string | null
  isUploadingSecondary?: boolean
  secondaryError?: string | null
  onSelectSecondaryImage?: (file: File) => void
  onRemoveSecondaryImage?: () => void
  draft: ParsedProduct
  isSaving: boolean
  trackStock: boolean
  storeInfo?: StoreLabelInfo | null
  onChange: (updated: ParsedProduct) => void
  onBack: () => void
  /** Recibe el borrador final, ya con la variante pendiente incluida. */
  onPublish: (finalDraft: ParsedProduct, trackStock: boolean) => void
}

export function ProductDraftEditor({
  imageUrl,
  originalImageUrl,
  cutoutFallbackImageUrl,
  hasCutoutImage = false,
  useOriginalImage = false,
  onToggleImageVariant,
  secondaryPreviewUrl,
  secondaryImageUrl,
  isUploadingSecondary = false,
  secondaryError,
  onSelectSecondaryImage,
  onRemoveSecondaryImage,
  draft,
  isSaving,
  trackStock,
  storeInfo,
  onChange,
  onBack,
  onPublish,
}: ProductDraftEditorProps) {
  const { opt1, opt2, retailLabel, wholesaleLabel, isFood, itemSingular } =
    getStoreLabels(storeInfo)
  const previewFallbacks =
    hasCutoutImage && !useOriginalImage
      ? [cutoutFallbackImageUrl, originalImageUrl]
      : [originalImageUrl]
  const { src: previewUrl, handleError: advancePreviewFallback } =
    usePreviewImageFallback(imageUrl, previewFallbacks)
  const mainPreviewUrl = previewUrl || imageUrl
  const handlePreviewError = () => {
    console.error('[CUTOUT_PREVIEW_ERROR]', mainPreviewUrl)
    advancePreviewFallback(mainPreviewUrl)
  }

  const suggestedSizes = (() => {
    const label = opt2.toLowerCase()
    if (label.includes('número') || label.includes('numero')) return '22, 23, 24'
    if (label.includes('medida') || label.includes('largo')) return '45 cm, 50 cm'
    if (label.includes('tamaño') || label.includes('tamano')) {
      return 'Chico, Mediano, Grande'
    }
    if (isFood) return '12 oz, 16 oz'
    return 'S, M, L'
  })()

  const secondaryInputRef = useRef<HTMLInputElement>(null)
  const secondaryDisplayUrl = secondaryPreviewUrl || secondaryImageUrl
  const [newColor, setNewColor] = useState('')
  const [newSizes, setNewSizes] = useState(suggestedSizes)
  // Solo consideramos el input de tamaño como "escrito" si el usuario lo tocó:
  // así el valor sugerido por defecto no crea una variante fantasma.
  const [sizesTouched, setSizesTouched] = useState(false)
  const [variantError, setVariantError] = useState<string | null>(null)
  const [addonDrafts, setAddonDrafts] = useState<EditableAddon[]>(() =>
    (draft.addons ?? []).map((addon) =>
      createEditableAddon({
        id: addon.id,
        name: addon.name,
        price: String(addon.price ?? ''),
        isAvailable: addon.isAvailable ?? true,
      })
    )
  )
  const [productTrackStock, setProductTrackStock] = useState(true)
  // Los precios se editan como texto para conservar capturas como `0.50` o
  // `33.` y evitar ceros a la izquierda (`033`); el borrador guarda números.
  const [retailPriceInput, setRetailPriceInput] = useState(() =>
    priceToInput(draft.retailPrice)
  )
  const [wholesalePriceInput, setWholesalePriceInput] = useState(() =>
    priceToInput(draft.wholesalePrice)
  )
  const [hasVariantPrices, setHasVariantPrices] = useState(() =>
    draft.variants.some((variant) =>
      variant.sizes.some(
        (sizeObj) =>
          typeof sizeObj.priceOverride === 'number' &&
          sizeObj.priceOverride > 0
      )
    )
  )

  const effectiveTrackStock = trackStock && productTrackStock

  const handlePriceChange = (
    field: 'retailPrice' | 'wholesalePrice',
    raw: string
  ) => {
    const sanitized = sanitizePriceInput(raw)
    if (field === 'retailPrice') {
      setRetailPriceInput(sanitized)
    } else {
      setWholesalePriceInput(sanitized)
    }
    // Un campo vacío (p. ej. Precio Combo / Paquete opcional) vale 0.
    onChange({ ...draft, [field]: toPriceValue(sanitized) })
  }

  const handlePriceBlur = (field: 'retailPrice' | 'wholesalePrice') => {
    const current =
      field === 'retailPrice' ? retailPriceInput : wholesalePriceInput
    const value = toPriceValue(current)
    const display = priceToInput(value)
    if (field === 'retailPrice') {
      setRetailPriceInput(display)
    } else {
      setWholesalePriceInput(display)
    }
    if (draft[field] !== value) {
      onChange({ ...draft, [field]: value })
    }
  }

  const buildSize = (size: string) => {
    const baseSize = effectiveTrackStock
      ? { size, available: true, stock: 1 }
      : productTrackStock
        ? { size, available: true }
        : { size, available: true, stock: 0 }

    return {
      ...baseSize,
      priceOverride: hasVariantPrices ? draft.retailPrice : null,
    }
  }

  const parseSizesInput = (value: string) =>
    value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(buildSize)

  const buildVariant = (color: string, sizesInput: string): ColorVariant => {
    const parsedSizes = parseSizesInput(sizesInput)
    return {
      color,
      hex: colorNameToHex(color),
      sizes: parsedSizes.length > 0 ? parsedSizes : [buildSize('Único')],
    }
  }

  /** Variante escrita pero aún no agregada con el botón `+ {opt1}`. */
  const buildPendingVariant = (): ColorVariant | null => {
    const cleanColor = newColor.trim()
    const typedSizes = sizesTouched ? newSizes.trim() : ''
    if (!cleanColor && !typedSizes) return null

    // Si escribió el color, respetamos el input de tamaño tal como se ve
    // (igual que si hubiera presionado el botón). Si solo escribió el
    // tamaño, usamos una opción 1 neutra para no perder la captura.
    return buildVariant(cleanColor || 'Estándar', newSizes)
  }

  /** Agrega una variante, fusionando tallas si la opción 1 ya existe. */
  const mergeVariant = (
    variants: ColorVariant[],
    incoming: ColorVariant | null
  ): ColorVariant[] => {
    if (!incoming) return variants

    const normalized = incoming.color.trim().toLowerCase()
    const existingIndex = variants.findIndex(
      (v) => v.color.trim().toLowerCase() === normalized
    )

    if (existingIndex === -1) return [...variants, incoming]

    return variants.map((variant, index) => {
      if (index !== existingIndex) return variant

      const sizes = [...variant.sizes]
      incoming.sizes.forEach((sizeObj) => {
        if (!sizes.some((s) => s.size === sizeObj.size)) sizes.push(sizeObj)
      })
      return { ...variant, sizes }
    })
  }

  const hasPendingInput =
    newColor.trim().length > 0 ||
    (sizesTouched && newSizes.trim().length > 0)

  const handleAddVariant = () => {
    const incoming = buildPendingVariant()
    if (!incoming) return

    onChange({
      ...draft,
      variants: mergeVariant(draft.variants, incoming),
    })
    setNewColor('')
    setSizesTouched(false)
    setVariantError(null)
  }

  const handleSecondaryFileChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0]
    if (file) onSelectSecondaryImage?.(file)
    event.target.value = ''
  }

  const handleAddonsChange = (next: EditableAddon[]) => {
    setAddonDrafts(next)
    const parsedAddons = toAddonPayload(next)
    if (parsedAddons.ok) {
      onChange({
        ...draft,
        addons: parsedAddons.addons.map((addon, index) => ({
          ...addon,
          sortOrder: index,
        })),
      })
    }
  }

  const handlePublish = () => {
    setVariantError(null)

    const parsedAddons = toAddonPayload(addonDrafts)
    if (!parsedAddons.ok) {
      setVariantError(parsedAddons.error)
      return
    }

    // Recupera lo que el usuario escribió aunque no haya presionado `+ {opt1}`.
    let variants = mergeVariant(draft.variants, buildPendingVariant())

    if (variants.length === 0) {
      if (allowsEmptyVariants(storeInfo?.businessType)) {
        // Giro sin opciones obligatorias (alimentos, belleza, general):
        // publicamos con una variante neutra en lugar de bloquear el guardado.
        variants = [
          createDefaultVariant({ withStock: effectiveTrackStock }),
        ]
      } else {
        setVariantError(missingVariantMessage(opt1, storeInfo?.businessType))
        return
      }
    }

    variants = variants.map((variant) => ({
      ...variant,
      sizes: variant.sizes.map((sizeObj) => ({
        ...sizeObj,
        priceOverride: hasVariantPrices
          ? typeof sizeObj.priceOverride === 'number' &&
            sizeObj.priceOverride > 0
            ? sizeObj.priceOverride
            : draft.retailPrice
          : null,
      })),
    }))

    const finalDraft: ParsedProduct = {
      ...draft,
      variants,
      addons: parsedAddons.addons.map((addon, index) => ({
        ...addon,
        sortOrder: index,
      })),
    }
    onChange(finalDraft)
    onPublish(finalDraft, productTrackStock)
  }

  const handleUpdateVariantHex = (color: string, hex: string) => {
    onChange({
      ...draft,
      variants: draft.variants.map((v) => (v.color === color ? { ...v, hex } : v)),
    })
  }

  const handleRemoveVariant = (colorToRemove: string) => {
    onChange({
      ...draft,
      variants: draft.variants.filter((v) => v.color !== colorToRemove),
    })
  }
  

  const handleToggleVariantPrices = (next: boolean) => {
    setHasVariantPrices(next)
    onChange({
      ...draft,
      variants: draft.variants.map((variant) => ({
        ...variant,
        sizes: variant.sizes.map((sizeObj) => ({
          ...sizeObj,
          priceOverride: next
            ? typeof sizeObj.priceOverride === 'number' &&
              sizeObj.priceOverride > 0
              ? sizeObj.priceOverride
              : draft.retailPrice
            : null,
        })),
      })),
    })
  }

  const handleUpdateSizePriceOverride = (
    variantIndex: number,
    sizeIndex: number,
    rawValue: string
  ) => {
    const parsed = Number(rawValue.replace(',', '.'))
    const priceOverride =
      rawValue.trim() === '' || !Number.isFinite(parsed) || parsed <= 0
        ? null
        : parsed

    onChange({
      ...draft,
      variants: draft.variants.map((variant, vIndex) => {
        if (vIndex !== variantIndex) return variant
        return {
          ...variant,
          sizes: variant.sizes.map((sizeObj, sIndex) => {
            if (sIndex !== sizeIndex) return sizeObj
            return { ...sizeObj, priceOverride }
          }),
        }
      }),
    })
  }

  const handleUpdateSizeStock = (
    variantIndex: number,
    sizeIndex: number,
    qty: number
  ) => {
    onChange({
      ...draft,
      variants: draft.variants.map((variant, vIndex) => {
        if (vIndex !== variantIndex) return variant

        return {
          ...variant,
          sizes: variant.sizes.map((sizeObj, sIndex) => {
            if (sIndex !== sizeIndex) return sizeObj

            return {
              ...sizeObj,
              stock: qty,
              available: qty > 0,
            }
          }),
        }
      }),
    })
  }

  const hasNoVariants = draft.variants.length === 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
        <img
          key={mainPreviewUrl}
          src={mainPreviewUrl}
          alt={draft.name}
          onError={handlePreviewError}
          className="h-16 w-16 rounded-xl object-cover bg-white border border-emerald-100"
        />
        <div className="min-w-0 flex-1">
          <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
            ✨ Borrador listo para revisar
          </span>
          <p className="text-xs text-emerald-700 mt-0.5">
            Revisa que los precios, {opt1.toLowerCase()} y {opt2.toLowerCase()}{' '}
            estén correctos antes de publicar.
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Fotos del {itemSingular}
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            La principal aparece en la cuadrícula; la secundaria se muestra en
            el detalle del producto.
          </p>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              Foto principal
            </p>
            <div className="relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
              <img
                key={mainPreviewUrl}
                src={mainPreviewUrl}
                alt={draft.name}
                onError={handlePreviewError}
                className="h-full w-full object-cover"
              />
            </div>
            {hasCutoutImage && originalImageUrl && onToggleImageVariant && (
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => onToggleImageVariant(false)}
                  className={`rounded-lg px-1.5 py-1.5 transition-colors cursor-pointer ${
                    !useOriginalImage
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Con fondo recortado
                </button>
                <button
                  type="button"
                  onClick={() => onToggleImageVariant(true)}
                  className={`rounded-lg px-1.5 py-1.5 transition-colors cursor-pointer ${
                    useOriginalImage
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Usar foto original
                </button>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              Foto secundaria / detalle — opcional
            </p>
            <input
              ref={secondaryInputRef}
              type="file"
              accept="image/*"
              onChange={handleSecondaryFileChange}
              disabled={isUploadingSecondary}
              className="hidden"
            />

            {secondaryDisplayUrl ? (
              <div className="relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                <img
                  src={secondaryDisplayUrl}
                  alt={`Foto secundaria de ${draft.name}`}
                  className="h-full w-full object-cover"
                />
                {isUploadingSecondary ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-white/80 px-2 text-center text-[11px] font-semibold text-gray-700 backdrop-blur-xs">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
                    Preparando y subiendo...
                  </div>
                ) : (
                  <div className="absolute inset-x-2 bottom-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => secondaryInputRef.current?.click()}
                      disabled={isUploadingSecondary}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-gray-900/85 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden />
                      Reemplazar
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSecondaryImage?.()}
                      disabled={isUploadingSecondary}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-white/90 py-1.5 text-[11px] font-semibold text-gray-900 backdrop-blur-xs disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden />
                      Quitar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => secondaryInputRef.current?.click()}
                disabled={isUploadingSecondary}
                className="flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-2 text-center text-gray-600 transition-colors hover:border-gray-900 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isUploadingSecondary ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
                    <span className="text-[11px] font-semibold text-gray-700">
                      Preparando y subiendo...
                    </span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-5 w-5" aria-hidden />
                    <span className="text-xs font-semibold text-gray-900">
                      Agregar foto secundaria
                    </span>
                    <span className="text-[10px] leading-snug text-gray-500">
                      Opcional · se optimiza automáticamente
                    </span>
                  </>
                )}
              </button>
            )}

            {secondaryError && (
              <p
                role="alert"
                className="mt-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-medium text-red-700"
              >
                {secondaryError}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-4">
        <Input
          label={`Nombre del ${itemSingular}`}
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={`Precio ${retailLabel} ($)`}
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={retailPriceInput}
            onFocus={(e) => e.target.select()}
            onChange={(e) => handlePriceChange('retailPrice', e.target.value)}
            onBlur={() => handlePriceBlur('retailPrice')}
          />
          <Input
            label={`Precio ${wholesaleLabel} ($)`}
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={wholesalePriceInput}
            onFocus={(e) => e.target.select()}
            onChange={(e) => handlePriceChange('wholesalePrice', e.target.value)}
            onBlur={() => handlePriceBlur('wholesalePrice')}
          />
        </div>

        <p className="text-[11px] text-gray-500">
          Puedes dejar el precio {wholesaleLabel.toLowerCase()} en 0 si tu giro
          no maneja tarifa por volumen (por ejemplo, alimentos o cafetería).
        </p>

        <Input
          label="Categoría"
          value={draft.category || ''}
          onChange={(e) => onChange({ ...draft, category: e.target.value })}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-gray-700">Descripción</label>
          <textarea
            rows={2}
            value={draft.description || ''}
            onChange={(e) => onChange({ ...draft, description: e.target.value })}
            className="w-full rounded-xl border border-gray-300 p-3 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-gray-900">
                Controlar existencias (Stock)
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Desactívalo para platillos o bebidas preparadas al momento
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={productTrackStock}
              aria-label="Controlar existencias (Stock)"
              onClick={() => setProductTrackStock((previous) => !previous)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                productTrackStock ? 'bg-gray-900' : 'bg-gray-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  productTrackStock ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          {!productTrackStock && (
            <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-semibold text-emerald-700">
              Sin control de stock: la cantidad inicial se guarda en 0 y el
              producto siempre estará disponible mientras esté activo.
            </p>
          )}
        </div>

        <AddonEditorList
          addons={addonDrafts}
          onChange={handleAddonsChange}
          disabled={isSaving}
        />

        {/* Variantes extraídas */}
        <div
          className={`flex flex-col gap-2.5 pt-3 ${
            hasNoVariants
              ? 'rounded-xl border border-amber-300 bg-amber-50 p-3'
              : 'border-t border-gray-100'
          }`}
        >
          <span className="text-sm font-medium text-gray-700">
            {opt1} y {opt2} detectados
          </span>

          {hasNoVariants && (
            <p className="text-xs font-medium text-amber-800">
              Aún no hay opciones de {opt1.toLowerCase()}.
              {allowsEmptyVariants(storeInfo?.businessType)
                ? ' Puedes agregarlas abajo o publicar y se usará la opción "Estándar".'
                : ' Agrega al menos una abajo antes de publicar.'}
            </p>
          )}

          {draft.variants.map((variant, variantIndex) => (
            <div
              key={variant.color}
              className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 p-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <label
                  className="relative mr-0.5 h-5 w-5 shrink-0 cursor-pointer overflow-hidden rounded-full border border-gray-300"
                  title="Cambiar color"
                >
                  <input
                    type="color"
                    value={ensureHex(variant.hex, variant.color)}
                    onChange={(e) => handleUpdateVariantHex(variant.color, e.target.value)}
                    aria-label={`${opt1} ${variant.color}`}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                  <span
                    className="block h-full w-full"
                    style={{ backgroundColor: ensureHex(variant.hex, variant.color) }}
                  />
                </label>
                <span className="text-xs font-bold text-gray-900 mr-1">
                  {variant.color}:
                </span>
                {variant.sizes.map((sizeObj, sizeIndex) => (
                  <div key={sizeObj.size} className="flex items-center gap-1">
                    <Chip
                      size="sm"
                      label={sizeObj.size}
                      active={sizeObj.available}
                    />
                    {hasVariantPrices && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-gray-500">
                        $
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={sizeObj.priceOverride ?? draft.retailPrice}
                          onChange={(e) =>
                            handleUpdateSizePriceOverride(
                              variantIndex,
                              sizeIndex,
                              e.target.value
                            )
                          }
                          className="w-14 rounded-lg border border-gray-300 bg-white px-1.5 py-1 text-center text-xs font-semibold text-gray-900"
                          aria-label={`Precio ${opt1.toLowerCase()} ${variant.color} ${opt2.toLowerCase()} ${sizeObj.size}`}
                        />
                      </span>
                    )}
                    {effectiveTrackStock && (
                      <input
                        type="number"
                        min={0}
                        value={sizeObj.stock ?? 0}
                        onChange={(e) => {
                          const qty = Math.max(
                            0,
                            parseInt(e.target.value || '0', 10) || 0
                          )
                          handleUpdateSizeStock(variantIndex, sizeIndex, qty)
                        }}
                        className="w-14 rounded-lg border border-gray-300 bg-white px-2 py-1 text-center text-xs font-semibold text-gray-900"
                        aria-label={`Existencias ${opt2.toLowerCase()} ${sizeObj.size}`}
                      />
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleRemoveVariant(variant.color)}
                className="text-xs text-red-600 hover:underline px-1 cursor-pointer"
              >
                Quitar
              </button>
            </div>
          ))}

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-gray-900">
                  Precios distintos por tamaño / variante
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Actívalo si cada tamaño o presentación tiene un precio
                  diferente al precio general.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasVariantPrices}
                aria-label="Precios distintos por tamaño / variante"
                onClick={() => handleToggleVariantPrices(!hasVariantPrices)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  hasVariantPrices ? 'bg-gray-900' : 'bg-gray-200'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    hasVariantPrices ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {hasVariantPrices && (
              <p className="mt-2 rounded-lg bg-white px-2.5 py-2 text-[11px] text-gray-500">
                Captura el precio de cada talla; el precio general se usa como
                referencia inicial.
              </p>
            )}
          </div>

          {/* Agregar opción adicional rápida */}
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={`${opt1} (ej. ${isFood ? 'Fresa' : 'Rojo'})`}
                value={newColor}
                onChange={(e) => {
                  setNewColor(e.target.value)
                  setVariantError(null)
                }}
                className="h-9 flex-1 rounded-lg border text-gray-600 border-gray-300 px-2.5 text-xs"
              />
              <input
                type="text"
                placeholder={`${opt2} (${suggestedSizes})`}
                value={newSizes}
                onChange={(e) => {
                  setNewSizes(e.target.value)
                  setSizesTouched(true)
                }}
                className="h-9 w-28 rounded-lg border text-gray-600  border-gray-300 px-2.5 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleAddVariant}
                disabled={!hasPendingInput}
              >
                + {opt1}
              </Button>
            </div>
            <p className="text-xs text-gray-500">
              Escribe una opción y presiona + {opt1} para añadirla antes de
              publicar.
            </p>
          </div>
        </div>
      </div>

      {variantError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {variantError}
        </div>
      )}

      <div className="flex gap-2.5">
        <Button type="button" variant="outline" onClick={onBack} disabled={isSaving}>
          ← Atrás
        </Button>
        <Button
          type="button"
          fullWidth
          size="lg"
          isLoading={isSaving}
          disabled={isUploadingSecondary}
          onClick={handlePublish}
        >
          Publicar en mi catálogo
        </Button>
      </div>
    </div>
  )
}