'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { formatAiErrorMessage } from '@/src/lib/ai-errors'
import { compressMenuImageForAI } from '@/src/lib/image-compression'

import {
  bulkCreateMenuProductsAction,
  extractMenuFromImageAction,
} from '../menu-import.actions'
import type {
  MenuImportVariantGroup,
  MenuImagePayload,
} from '../menu-import.schema'

interface MenuBulkImportModalProps {
  onClose: () => void
}

interface PreparedPhoto extends MenuImagePayload {
  id: string
  name: string
  dataUrl: string
  sizeBytes: number
}

interface ReviewAddon {
  id: string
  name: string
  price: string
}

interface ReviewItem {
  id: string
  selected: boolean
  name: string
  description: string
  price: string
  variants: MenuImportVariantGroup[]
  addons: ReviewAddon[]
}

interface ReviewCategory {
  id: string
  name: string
  items: ReviewItem[]
}

type Step = 1 | 2 | 3
type ImportState = 'idle' | 'importing' | 'success' | 'error'

const MAX_PHOTOS = 3
const REVIEW_ERROR_DEFAULT = 'Revisa los datos e intenta de nuevo.'
const IMPORT_ERROR_DEFAULT =
  'No pudimos importar los productos. Revisa tu conexión e intenta de nuevo.'

let idSequence = 0
function createId(prefix: string): string {
  idSequence += 1
  return `${prefix}-${Date.now()}-${idSequence}`
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function parsePriceInput(value: string): number {
  return Number(value.trim().replace(',', '.'))
}

const STEPS: Array<{ number: Step; label: string }> = [
  { number: 1, label: 'Fotos del menú' },
  { number: 2, label: 'Revisar platillos' },
  { number: 3, label: 'Importar' },
]

export function MenuBulkImportModal({ onClose }: MenuBulkImportModalProps) {
  const router = useRouter()
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<Step>(1)
  const [photos, setPhotos] = useState<PreparedPhoto[]>([])
  const [isPreparingPhotos, setIsPreparingPhotos] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const [reviewCategories, setReviewCategories] = useState<ReviewCategory[]>(
    []
  )
  const [reviewError, setReviewError] = useState<string | null>(null)

  const [importState, setImportState] = useState<ImportState>('idle')
  const [importError, setImportError] = useState<string | null>(null)
  const [importSummary, setImportSummary] = useState<{
    createdProducts: number
    createdCategories: number
    totalCategories: number
  } | null>(null)

  const isImporting = importState === 'importing'
  const isBusy = isAnalyzing || isImporting || isPreparingPhotos

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isBusy, onClose])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  const totalItems = useMemo(
    () => reviewCategories.reduce((sum, category) => sum + category.items.length, 0),
    [reviewCategories]
  )
  const selectedCount = useMemo(
    () =>
      reviewCategories.reduce(
        (sum, category) =>
          sum + category.items.filter((item) => item.selected).length,
        0
      ),
    [reviewCategories]
  )

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || isPreparingPhotos) return

    const incoming = Array.from(fileList)
    const remaining = MAX_PHOTOS - photos.length
    if (remaining <= 0) {
      setUploadError(
        `Ya tienes ${MAX_PHOTOS} fotos. Elimina una para agregar otra.`
      )
      return
    }

    const accepted = incoming.slice(0, remaining)
    const rejectedCount = incoming.length - accepted.length

    if (accepted.some((file) => !file.type.startsWith('image/'))) {
      setUploadError('Selecciona únicamente archivos de imagen.')
      return
    }

    setUploadError(null)
    setIsPreparingPhotos(true)

    try {
      const prepared = await Promise.all(
        accepted.map(async (file) => {
          const compressed = await compressMenuImageForAI(file)
          return {
            id: createId('photo'),
            name: file.name || 'foto-menu.jpg',
            base64: compressed.base64,
            mimeType: compressed.mimeType,
            dataUrl: compressed.dataUrl,
            sizeBytes: compressed.sizeBytes,
          } satisfies PreparedPhoto
        })
      )

      setPhotos((prev) => [...prev, ...prepared].slice(0, MAX_PHOTOS))

      if (rejectedCount > 0) {
        setUploadError(
          accepted.length === 1
            ? `Solo se agregó 1 foto porque el máximo es ${MAX_PHOTOS}.`
            : `Solo se agregaron ${accepted.length} fotos porque el máximo es ${MAX_PHOTOS}.`
        )
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('imagen')
          ? error.message
          : 'No pudimos preparar una de las fotos. Intenta con otra imagen.'
      setUploadError(message)
    } finally {
      setIsPreparingPhotos(false)
    }
  }

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    void handleFilesSelected(event.target.files)
    event.target.value = ''
  }

  const handleRemovePhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((photo) => photo.id !== photoId))
    setUploadError(null)
  }

  const handleAnalyze = async () => {
    if (photos.length === 0) {
      setUploadError('Sube al menos una foto del menú.')
      return
    }

    setUploadError(null)
    setIsAnalyzing(true)

    try {
      const result = await extractMenuFromImageAction({
        images: photos.map((photo) => ({
          base64: photo.base64,
          mimeType: photo.mimeType,
        })),
      })

      if (!result.success) {
        setUploadError(result.error)
        return
      }

      const categories: ReviewCategory[] = result.menu.categories.map(
        (category) => ({
          id: createId('category'),
          name: category.name,
          items: category.items.map((item) => ({
            id: createId('item'),
            selected: true,
            name: item.name,
            description: item.description ?? '',
            price: String(item.price),
            variants: item.variants ?? [],
            addons: (item.addons ?? []).map((addon) => ({
              id: createId('addon'),
              name: addon.name,
              price: String(addon.price ?? 0),
            })),
          })),
        })
      )

      setReviewCategories(categories)
      setReviewError(null)
      setStep(2)
    } catch (error) {
      setUploadError(formatAiErrorMessage(error))
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleAddCategory = () => {
    setReviewCategories((prev) => [
      ...prev,
      {
        id: createId('category'),
        name: prev.length === 0 ? 'General' : '',
        items: [],
      },
    ])
  }

  const handleUpdateCategoryName = (categoryId: string, name: string) => {
    setReviewCategories((prev) =>
      prev.map((category) =>
        category.id === categoryId ? { ...category, name } : category
      )
    )
  }

  const handleRemoveCategory = (categoryId: string) => {
    setReviewCategories((prev) =>
      prev.filter((category) => category.id !== categoryId)
    )
  }

  const handleAddItem = (categoryId: string) => {
    setReviewCategories((prev) =>
      prev.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              items: [
                ...category.items,
                {
                  id: createId('item'),
                  selected: true,
                  name: '',
                  description: '',
                  price: '0',
                  variants: [],
                  addons: [],
                },
              ],
            }
          : category
      )
    )
  }

  const handleUpdateItem = (
    categoryId: string,
    itemId: string,
    patch: Partial<ReviewItem>
  ) => {
    setReviewCategories((prev) =>
      prev.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              items: category.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              ),
            }
          : category
      )
    )
  }

  const handleRemoveItem = (categoryId: string, itemId: string) => {
    setReviewCategories((prev) =>
      prev.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              items: category.items.filter((item) => item.id !== itemId),
            }
          : category
      )
    )
  }

  const handleMoveItem = (
    fromCategoryId: string,
    itemId: string,
    toCategoryId: string
  ) => {
    if (fromCategoryId === toCategoryId) return
    setReviewCategories((prev) => {
      const source = prev.find((category) => category.id === fromCategoryId)
      const item = source?.items.find((entry) => entry.id === itemId)
      if (!item) return prev

      return prev.map((category) => {
        if (category.id === fromCategoryId) {
          return {
            ...category,
            items: category.items.filter((entry) => entry.id !== itemId),
          }
        }
        if (category.id === toCategoryId) {
          return { ...category, items: [...category.items, item] }
        }
        return category
      })
    })
  }

  const handleAddAddon = (categoryId: string, itemId: string) => {
    handleUpdateItem(categoryId, itemId, {
      addons: [
        ...(reviewCategories
          .find((category) => category.id === categoryId)
          ?.items.find((item) => item.id === itemId)?.addons ?? []),
        { id: createId('addon'), name: '', price: '0' },
      ],
    })
  }

  const handleUpdateAddon = (
    categoryId: string,
    itemId: string,
    addonId: string,
    patch: Partial<ReviewAddon>
  ) => {
    const category = reviewCategories.find((entry) => entry.id === categoryId)
    const item = category?.items.find((entry) => entry.id === itemId)
    if (!item) return
    handleUpdateItem(categoryId, itemId, {
      addons: item.addons.map((addon) =>
        addon.id === addonId ? { ...addon, ...patch } : addon
      ),
    })
  }

  const handleRemoveAddon = (
    categoryId: string,
    itemId: string,
    addonId: string
  ) => {
    const category = reviewCategories.find((entry) => entry.id === categoryId)
    const item = category?.items.find((entry) => entry.id === itemId)
    if (!item) return
    handleUpdateItem(categoryId, itemId, {
      addons: item.addons.filter((addon) => addon.id !== addonId),
    })
  }

  const handleSetAllSelected = (selected: boolean) => {
    setReviewCategories((prev) =>
      prev.map((category) => ({
        ...category,
        items: category.items.map((item) => ({ ...item, selected })),
      }))
    )
  }

  const buildBulkPayload = () => {
    const categories = reviewCategories
      .map((category) => ({
        name: category.name.trim(),
        items: category.items
          .filter((item) => item.selected)
          .map((item) => ({
            name: item.name.trim(),
            description: item.description.trim() || null,
            price: parsePriceInput(item.price),
            variants: item.variants,
            addons: item.addons
              .filter((addon) => addon.name.trim().length > 0)
              .map((addon) => ({
                name: addon.name.trim(),
                price: parsePriceInput(addon.price || '0'),
              })),
          })),
      }))
      .filter((category) => category.items.length > 0)

    if (categories.length === 0) {
      return {
        error: 'Selecciona al menos un platillo para importar.',
      } as const
    }

    for (const category of categories) {
      if (!category.name) {
        return {
          error: 'Asigna un nombre a cada categoría antes de importar.',
        } as const
      }
      for (const item of category.items) {
        if (!item.name) {
          return {
            error: 'Revisa que cada platillo seleccionado tenga nombre.',
          } as const
        }
        if (!Number.isFinite(item.price) || item.price < 0) {
          return {
            error: 'Revisa que cada platillo seleccionado tenga un precio válido.',
          } as const
        }
        for (const addon of item.addons) {
          if (!addon.name.trim()) continue
          if (!Number.isFinite(addon.price) || addon.price < 0) {
            return {
              error: `Revisa el precio del extra "${addon.name.trim()}".`,
            } as const
          }
        }
      }
    }

    return { categories } as const
  }

  const handleImport = async () => {
    const payload = buildBulkPayload()
    if ('error' in payload) {
      setReviewError(payload.error ?? REVIEW_ERROR_DEFAULT)
      return
    }

    setReviewError(null)
    setImportError(null)
    setImportSummary(null)
    setStep(3)
    setImportState('importing')

    try {
      const result = await bulkCreateMenuProductsAction({
        categories: payload.categories,
      })

      if (!result.success) {
        setImportError(result.error)
        setImportState('error')
        return
      }

      setImportSummary({
        createdProducts: result.createdProducts,
        createdCategories: result.createdCategories,
        totalCategories: result.totalCategories,
      })
      setImportState('success')
      router.refresh()
    } catch (error) {
      setImportError(formatAiErrorMessage(error) || IMPORT_ERROR_DEFAULT)
      setImportState('error')
    }
  }

  const handleClose = () => {
    if (isBusy) return
    onClose()
  }

  const handleFinish = () => {
    router.refresh()
    onClose()
  }

  const handleBackToReview = () => {
    setStep(2)
    setImportState('idle')
    setImportError(null)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-bulk-import-title"
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2
                id="menu-bulk-import-title"
                className="truncate text-sm font-extrabold text-gray-900 sm:text-base"
              >
                Importar menú desde fotos
              </h2>
              <p className="truncate text-[11px] text-gray-500 sm:text-xs">
                Detecta platillos, precios y extras desde fotos de tu carta.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            aria-label="Cerrar importador de menú"
            className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <ol className="flex items-center gap-1.5 border-b border-gray-100 bg-gray-50/80 px-4 py-2.5 sm:gap-3 sm:px-5">
          {STEPS.map((entry, index) => {
            const isActive = step === entry.number
            const isDone = step > entry.number
            return (
              <li key={entry.number} className="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : isActive
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {isDone ? <Check className="h-3 w-3" aria-hidden /> : entry.number}
                </span>
                <span
                  className={`truncate text-[10px] font-semibold sm:text-[11px] ${
                    isActive
                      ? 'text-gray-900'
                      : isDone
                        ? 'text-emerald-700'
                        : 'text-gray-500'
                  }`}
                >
                  {entry.label}
                </span>
                {index < STEPS.length - 1 && (
                  <span className="ml-1 hidden h-px flex-1 bg-gray-200 sm:block" />
                )}
              </li>
            )
          })}
        </ol>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {step === 1 && (
            <div className="flex flex-col gap-4">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleInputChange}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleInputChange}
                className="hidden"
              />

              <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/80 p-4 text-center sm:p-5">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-gray-600 shadow-2xs">
                  <ImagePlus className="h-5 w-5" aria-hidden />
                </span>
                <p className="mt-2.5 text-sm font-bold text-gray-900">
                  Sube fotos de tu menú
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-gray-500">
                  Toma fotos claras de cada página o sección de tu carta. Puedes
                  agregar hasta {MAX_PHOTOS} imágenes.
                </p>
                <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={
                      isPreparingPhotos || photos.length >= MAX_PHOTOS
                    }
                  >
                    <Camera className="h-4 w-4" aria-hidden />
                    Tomar foto
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={
                      isPreparingPhotos || photos.length >= MAX_PHOTOS
                    }
                  >
                    <Upload className="h-4 w-4" aria-hidden />
                    Elegir fotos
                  </Button>
                </div>
                {isPreparingPhotos && (
                  <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    Preparando fotos...
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-gray-700">
                  Fotos agregadas ({photos.length}/{MAX_PHOTOS})
                </p>
                {photos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotos([])
                      setUploadError(null)
                    }}
                    disabled={isPreparingPhotos || isAnalyzing}
                    className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 disabled:opacity-40 cursor-pointer"
                  >
                    Quitar todas
                  </button>
                )}
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group relative overflow-hidden rounded-xl border border-gray-200 bg-gray-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.dataUrl}
                        alt={photo.name}
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(photo.id)}
                        disabled={isAnalyzing}
                        aria-label={`Quitar ${photo.name}`}
                        className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-colors hover:bg-black/80 disabled:opacity-40 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      <div className="flex items-center justify-between gap-2 bg-white px-2 py-1.5">
                        <span className="truncate text-[10px] font-semibold text-gray-700">
                          {photo.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-gray-400">
                          {formatFileSize(photo.sizeBytes)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isAnalyzing && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-900"
                >
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  <span>
                    Analizando tu menú para detectar platillos, precios y
                    extras...
                  </span>
                </div>
              )}

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {uploadError}
                </div>
              )}

              <div className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-sky-900">
                Las fotos se usan únicamente para leer los platillos y precios
                de tu carta.{' '}
                <strong>No se guardan en nuestros servidores</strong> ni
                aparecen como fotos de tus productos (podrás agregar fotos
                individuales después si lo deseas).
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-3.5">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
                <p className="font-bold">Los platillos se importarán sin foto</p>
                <p className="mt-0.5">
                  Podrás agregar fotos después desde Inventario. Si quieres que tu
                  catálogo se vea completo desde el inicio, combínalo con la
                  tarjeta <strong>«Carta Minimalista»</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-gray-600">
                  {selectedCount} de {totalItems} platillos seleccionados
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSetAllSelected(true)}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Seleccionar todo
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetAllSelected(false)}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    Deseleccionar todo
                  </button>
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden />
                    Categoría
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {reviewCategories.map((category) => (
                  <section
                    key={category.id}
                    className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
                  >
                    <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50/80 px-3 py-2.5">
                      <input
                        type="text"
                        value={category.name}
                        onChange={(event) =>
                          handleUpdateCategoryName(category.id, event.target.value)
                        }
                        placeholder="Nombre de la categoría"
                        aria-label="Nombre de la categoría"
                        className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-extrabold uppercase tracking-wide text-gray-800 placeholder:font-normal placeholder:normal-case placeholder:tracking-normal focus:border-gray-300 focus:bg-white focus:outline-none"
                      />
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-gray-500 ring-1 ring-gray-200">
                        {category.items.filter((item) => item.selected).length}/
                        {category.items.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddItem(category.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-gray-700 ring-1 ring-gray-200 transition-colors hover:bg-gray-100 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden />
                        Platillo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(category.id)}
                        aria-label={`Quitar categoría ${category.name || 'sin nombre'}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>

                    {category.items.length === 0 ? (
                      <div className="px-3 py-5 text-center text-[11px] text-gray-500">
                        Esta categoría aún no tiene platillos.{' '}
                        <button
                          type="button"
                          onClick={() => handleAddItem(category.id)}
                          className="font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Agregar el primero
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {category.items.map((item) => (
                          <div
                            key={item.id}
                            className={`flex items-start gap-2.5 px-3 py-3 transition-opacity ${
                              item.selected ? '' : 'opacity-55'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={(event) =>
                                handleUpdateItem(category.id, item.id, {
                                  selected: event.target.checked,
                                })
                              }
                              aria-label={`Incluir ${item.name || 'platillo'}`}
                              className="mt-2 h-4 w-4 shrink-0 rounded border-gray-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                            />

                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px]">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={(event) =>
                                    handleUpdateItem(category.id, item.id, {
                                      name: event.target.value,
                                    })
                                  }
                                  placeholder="Nombre del platillo"
                                  aria-label="Nombre del platillo"
                                  className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                                />
                                <div className="relative">
                                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                                    $
                                  </span>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    step="0.5"
                                    value={item.price}
                                    onChange={(event) =>
                                      handleUpdateItem(category.id, item.id, {
                                        price: event.target.value,
                                      })
                                    }
                                    aria-label="Precio del platillo"
                                    className="h-9 w-full rounded-lg border border-gray-200 bg-white pl-6 pr-2.5 text-right text-xs font-bold text-gray-900 focus:border-gray-900 focus:outline-none"
                                  />
                                </div>
                              </div>

                              <input
                                type="text"
                                value={item.description}
                                onChange={(event) =>
                                  handleUpdateItem(category.id, item.id, {
                                    description: event.target.value,
                                  })
                                }
                                placeholder="Descripción corta (opcional)"
                                aria-label="Descripción del platillo"
                                className="h-8 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-[11px] text-gray-700 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                              />

                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {item.variants.length > 0 ? (
                                  <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                                    {item.variants.map((group, groupIndex) => (
                                      <span
                                        key={`${item.id}-${groupIndex}-${group.groupName}`}
                                        className="max-w-full truncate rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600"
                                        title={`${group.groupName}: ${group.options
                                          .map((option) =>
                                            option.priceDelta
                                              ? `${option.name} (+$${option.priceDelta})`
                                              : option.name
                                          )
                                          .join(', ')}`}
                                      >
                                        <strong className="text-gray-800">
                                          {group.groupName}:
                                        </strong>{' '}
                                        {group.options
                                          .map((option) =>
                                            option.priceDelta
                                              ? `${option.name} (+$${option.priceDelta})`
                                              : option.name
                                          )
                                          .join(' · ')}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-gray-400">
                                    Sin variantes detectadas
                                  </span>
                                )}

                                <div className="flex shrink-0 items-center gap-1.5">
                                  {reviewCategories.length > 1 && (
                                    <select
                                      value={category.id}
                                      onChange={(event) =>
                                        handleMoveItem(
                                          category.id,
                                          item.id,
                                          event.target.value
                                        )
                                      }
                                      aria-label="Mover platillo a otra categoría"
                                      className="h-7 max-w-[120px] cursor-pointer rounded-lg border border-gray-200 bg-white px-1.5 text-[10px] font-semibold text-gray-600 focus:border-gray-900 focus:outline-none"
                                    >
                                      {reviewCategories.map((target) => (
                                        <option key={target.id} value={target.id}>
                                          {target.name || 'Sin nombre'}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveItem(category.id, item.id)
                                    }
                                    aria-label={`Quitar ${item.name || 'platillo'}`}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                                  </button>
                                </div>
                              </div>

                              <div className="rounded-lg border border-sky-100 bg-sky-50/60 p-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wide text-sky-800">
                                    Extras / modificadores ({item.addons.length})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddAddon(category.id, item.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[10px] font-bold text-sky-800 ring-1 ring-sky-200 transition-colors hover:bg-sky-100 cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" aria-hidden />
                                    Extra
                                  </button>
                                </div>

                                {item.addons.length === 0 ? (
                                  <p className="mt-1 text-[10px] text-sky-700/70">
                                    Sin extras detectados. Puedes agregar
                                    modificadores opcionales con costo.
                                  </p>
                                ) : (
                                  <div className="mt-2 flex flex-col gap-1.5">
                                    {item.addons.map((addon) => (
                                      <div
                                        key={addon.id}
                                        className="flex items-center gap-1.5"
                                      >
                                        <input
                                          type="text"
                                          value={addon.name}
                                          onChange={(event) =>
                                            handleUpdateAddon(
                                              category.id,
                                              item.id,
                                              addon.id,
                                              { name: event.target.value }
                                            )
                                          }
                                          placeholder="Ej. Extra queso"
                                          aria-label="Nombre del extra"
                                          className="h-7 min-w-0 flex-1 rounded-md border border-sky-200 bg-white px-2 text-[11px] text-gray-900 placeholder:text-gray-400 focus:border-sky-500 focus:outline-none"
                                        />
                                        <div className="relative w-20 shrink-0">
                                          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-gray-400">
                                            $
                                          </span>
                                          <input
                                            type="number"
                                            inputMode="decimal"
                                            min={0}
                                            step="0.5"
                                            value={addon.price}
                                            onChange={(event) =>
                                              handleUpdateAddon(
                                                category.id,
                                                item.id,
                                                addon.id,
                                                { price: event.target.value }
                                              )
                                            }
                                            aria-label="Precio del extra"
                                            className="h-7 w-full rounded-md border border-sky-200 bg-white pl-5 pr-1.5 text-right text-[11px] font-bold text-gray-900 focus:border-sky-500 focus:outline-none"
                                          />
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveAddon(
                                              category.id,
                                              item.id,
                                              addon.id
                                            )
                                          }
                                          aria-label={`Quitar extra ${addon.name || ''}`}
                                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sky-700/60 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                        >
                                          <Trash2
                                            className="h-3 w-3"
                                            aria-hidden
                                          />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>

              {reviewError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {reviewError}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col items-center gap-4 py-4 text-center">
              {importState === 'importing' && (
                <div className="w-full max-w-md rounded-2xl border border-emerald-100 bg-emerald-50/60 px-5 py-8">
                  <Loader2
                    className="mx-auto h-9 w-9 animate-spin text-emerald-600"
                    aria-hidden
                  />
                  <p className="mt-3 text-sm font-extrabold text-gray-900">
                    Importando {selectedCount}{' '}
                    {selectedCount === 1 ? 'producto' : 'productos'}...
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Creando categorías y publicando tus platillos en el catálogo.
                  </p>
                  <div className="mx-auto mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-emerald-100">
                    <div className="h-full w-2/3 animate-pulse rounded-full bg-emerald-600" />
                  </div>
                </div>
              )}

              {importState === 'error' && (
                <div className="w-full max-w-md rounded-2xl border border-red-200 bg-red-50 px-5 py-6">
                  <p className="text-sm font-extrabold text-red-900">
                    No pudimos completar la importación
                  </p>
                  <p className="mt-1 text-xs text-red-700">
                    {importError || IMPORT_ERROR_DEFAULT}
                  </p>
                  <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      onClick={handleBackToReview}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden />
                      Volver a revisar
                    </Button>
                    <Button type="button" size="md" onClick={() => void handleImport()}>
                      Reintentar importación
                    </Button>
                  </div>
                </div>
              )}

              {importState === 'success' && importSummary && (
                <div className="w-full max-w-md rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-7">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Check className="h-6 w-6" aria-hidden />
                  </span>
                  <p className="mt-3 text-base font-extrabold text-gray-900">
                    ¡{importSummary.createdProducts}{' '}
                    {importSummary.createdProducts === 1
                      ? 'producto importado'
                      : 'productos importados'}!
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-left">
                    <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-emerald-100">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                        Productos
                      </span>
                      <span className="text-lg font-extrabold text-gray-900">
                        {importSummary.createdProducts}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-emerald-100">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                        Categorías
                      </span>
                      <span className="text-lg font-extrabold text-gray-900">
                        {importSummary.totalCategories}
                      </span>
                      {importSummary.createdCategories > 0 && (
                        <span className="block text-[10px] text-emerald-700">
                          {importSummary.createdCategories} nueva
                          {importSummary.createdCategories === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-gray-600">
                    Tus platillos ya están activos y sin foto. Puedes agregarles
                    fotos después desde Inventario o usar la tarjeta{' '}
                    <strong>«Carta Minimalista»</strong> para una presentación
                    limpia.
                  </p>
                  <Button
                    type="button"
                    size="md"
                    className="mt-4 !bg-emerald-600 hover:!bg-emerald-700"
                    onClick={handleFinish}
                  >
                    Ver mi inventario
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {step === 1 && (
          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 px-4 py-3.5 sm:flex-row sm:justify-between sm:px-5">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleClose}
              disabled={isBusy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="md"
              className="!bg-emerald-600 hover:!bg-emerald-700"
              onClick={() => void handleAnalyze()}
              isLoading={isAnalyzing}
              disabled={
                photos.length === 0 || isPreparingPhotos || isAnalyzing
              }
            >
              {!isAnalyzing && <Sparkles className="h-4 w-4" aria-hidden />}
              {isAnalyzing ? 'Analizando tu menú...' : 'Analizar menú'}
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 px-4 py-3.5 sm:flex-row sm:justify-between sm:px-5">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => {
                setReviewError(null)
                setStep(1)
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Volver a fotos
            </Button>
            <Button
              type="button"
              size="md"
              className="!bg-emerald-600 hover:!bg-emerald-700"
              onClick={() => void handleImport()}
              disabled={selectedCount === 0}
            >
              <Check className="h-4 w-4" aria-hidden />
              Importar {selectedCount}{' '}
              {selectedCount === 1 ? 'producto' : 'productos'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
