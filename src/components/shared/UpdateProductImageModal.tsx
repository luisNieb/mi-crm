'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, RefreshCw, Trash2 } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { useImageStudio } from '@/src/hooks/useImageStudio'
import { usePreviewImageFallback } from '@/src/hooks/usePreviewImageFallback'
import {
  uploadProductPhoto,
  uploadProductSecondaryPhoto,
} from '@/src/lib/cloudinary-upload'
import {
  discardUnsavedProductImageAction,
  updateProductImageAction,
} from '@/src/app/actions/product.actions'

interface UpdateProductImageModalProps {
  productId: string
  productName: string
  currentImageUrl: string | null
  currentSecondaryImageUrl?: string | null
  onClose: () => void
  onSaved: (imageUrl: string | null, secondaryImageUrl: string | null) => void
}

type SaveStatus = 'idle' | 'uploading' | 'saving' | 'success'

const GENERIC_ERROR =
  'No pudimos actualizar las fotos. Revisa tu conexión e intenta de nuevo.'

// Nunca mostramos JSON crudo ni detalles técnicos de Cloudinary en la UI.
function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : ''
  if (!raw) return GENERIC_ERROR

  const looksTechnical =
    raw.startsWith('{') ||
    raw.startsWith('[') ||
    /cloudinary|fetch failed|failed to fetch|load failed|network|econnreset|etimedout|timeout|abort|status \d{3}/i.test(
      raw
    )

  return looksTechnical ? GENERIC_ERROR : raw
}

function discardTempImage(url: string | null | undefined) {
  if (!url) return
  void discardUnsavedProductImageAction(url).catch(() => {
    // La limpieza es best-effort: no debe interrumpir la edición.
  })
}

function discardUploadedMain(
  images: { originalImage: string; processedImage: string } | null
) {
  if (!images) return
  new Set([images.processedImage, images.originalImage]).forEach((url) =>
    discardTempImage(url)
  )
}

export function UpdateProductImageModal({
  productId,
  productName,
  currentImageUrl,
  currentSecondaryImageUrl = null,
  onClose,
  onSaved,
}: UpdateProductImageModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const secondaryInputRef = useRef<HTMLInputElement>(null)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [removeBg, setRemoveBg] = useState(true)
  const mainStudio = useImageStudio()
  const { src: previewUrl, handleError: advancePreviewFallback } =
    usePreviewImageFallback(
      mainStudio.activePreviewUrl,
      mainStudio.originalPreviewUrl
    )
  const handlePreviewError = () => {
    console.error('[CUTOUT_PREVIEW_ERROR]', previewUrl)
    advancePreviewFallback(previewUrl)
  }
  const {
    src: currentPreviewUrl,
    handleError: advanceCurrentPreviewFallback,
  } = usePreviewImageFallback(currentImageUrl, null)
  const handleCurrentPreviewError = () => {
    console.error('[CUTOUT_PREVIEW_ERROR]', currentPreviewUrl)
    advanceCurrentPreviewFallback(currentPreviewUrl)
  }

  const [secondaryFile, setSecondaryFile] = useState<File | null>(null)
  const [secondaryPreviewUrl, setSecondaryPreviewUrl] = useState<string | null>(
    null
  )
  const [removeSecondary, setRemoveSecondary] = useState(false)

  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const isBusy = status === 'uploading' || status === 'saving'
  const isProcessing = mainStudio.isPreparing
  const isDisabled = isBusy || isProcessing

  useEffect(() => {
    return () => {
      if (secondaryPreviewUrl) URL.revokeObjectURL(secondaryPreviewUrl)
    }
  }, [secondaryPreviewUrl])

  const displaySecondaryUrl =
    secondaryPreviewUrl ||
    (removeSecondary ? null : currentSecondaryImageUrl) ||
    null

  const hasSecondaryChange = Boolean(
    secondaryFile || (removeSecondary && currentSecondaryImageUrl)
  )
  const hasAnyChange = Boolean(selectedFile || hasSecondaryChange)

  const handleSelectFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen válido.')
      return
    }

    setSelectedFile(file)
    setError(null)
    setStatus('idle')
    void mainStudio.prepare(file, removeBg)
  }

  const handleToggleRemoveBg = (next: boolean) => {
    setRemoveBg(next)
    setError(null)
    if (selectedFile) {
      void mainStudio.prepare(selectedFile, next)
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) handleSelectFile(file)
    event.target.value = ''
  }

  const handleSelectSecondaryFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen válido.')
      return
    }

    setSecondaryFile(file)
    setSecondaryPreviewUrl(URL.createObjectURL(file))
    setRemoveSecondary(false)
    setError(null)
    setStatus('idle')
  }

  const handleSecondaryFileChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0]
    if (file) handleSelectSecondaryFile(file)
    event.target.value = ''
  }

  const handleRemoveSecondary = () => {
    setSecondaryFile(null)
    setSecondaryPreviewUrl(null)
    setRemoveSecondary(Boolean(currentSecondaryImageUrl))
    setError(null)
    setStatus('idle')
  }

  const handleSave = async () => {
    if (!hasAnyChange) {
      setError('Primero toma o selecciona una nueva foto o ajusta la secundaria.')
      return
    }
    if (isProcessing) {
      setError('Espera a que termine de procesarse la foto principal.')
      return
    }

    setError(null)
    setStatus('uploading')

    let uploadedMain: Awaited<ReturnType<typeof uploadProductPhoto>> | null =
      null
    let uploadedSecondary: Awaited<
      ReturnType<typeof uploadProductSecondaryPhoto>
    > | null = null

    try {
      if (selectedFile) {
        if (!mainStudio.prepared) {
          setError(
            mainStudio.error ||
              'No se pudo preparar la foto principal. Selecciónala de nuevo.'
          )
          setStatus('idle')
          return
        }
        const useCutout = Boolean(
          mainStudio.showCutout &&
            mainStudio.prepared.hasTransparentBg &&
            mainStudio.prepared.cutoutBlob
        )
        const preparedToUpload = useCutout
          ? mainStudio.prepared
          : {
              ...mainStudio.prepared,
              cutoutBlob: null,
              hasTransparentBg: false,
            }
        uploadedMain = await uploadProductPhoto(preparedToUpload)
      }

      if (secondaryFile) {
        uploadedSecondary = await uploadProductSecondaryPhoto(secondaryFile)
      }

      setStatus('saving')

      const result = await updateProductImageAction({
        productId,
        ...(uploadedMain
          ? {
              imageUrl: uploadedMain.processedImage,
              originalImage: uploadedMain.originalImage,
            }
          : {}),
        ...(uploadedSecondary
          ? { secondaryImageUrl: uploadedSecondary.secondaryImageUrl }
          : removeSecondary
            ? { secondaryImageUrl: null }
            : {}),
      })

      if (!result.success) {
        discardUploadedMain(uploadedMain)
        discardTempImage(uploadedSecondary?.secondaryImageUrl)
        setError(result.error)
        setStatus('idle')
        return
      }

      setStatus('success')
      onSaved(result.imageUrl, result.secondaryImageUrl)
    } catch (err) {
      const message = friendlyError(err)
      discardUploadedMain(uploadedMain)
      discardTempImage(uploadedSecondary?.secondaryImageUrl)
      setError(message)
      setStatus('idle')
    }
  }

  const handleClose = () => {
    if (isBusy) return
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-product-image-title"
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="min-w-0">
            <h3
              id="update-product-image-title"
              className="truncate text-sm font-extrabold text-gray-900"
            >
              Fotos del producto
            </h3>
            <p className="truncate text-[11px] text-gray-500">{productName}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            aria-label="Cerrar"
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="my-3 flex-1 overflow-y-auto">
          {status === 'success' ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white">
                ✓
              </span>
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  ¡Fotos actualizadas!
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Las fotos anteriores reemplazadas se eliminaron para liberar
                  espacio.
                </p>
              </div>
              <Button type="button" className="mt-1" onClick={onClose}>
                Cerrar
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Foto principal actual
                </p>
                <div className="flex h-40 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                  {currentPreviewUrl ? (
                    <img
                      key={currentPreviewUrl}
                      src={currentPreviewUrl}
                      alt={`Foto actual de ${productName}`}
                      onError={handleCurrentPreviewError}
                      className="h-40 w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-gray-400">
                      <ImagePlus className="h-6 w-6" aria-hidden />
                      <span className="text-[11px] font-semibold">
                        Este producto aún no tiene foto
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <input
                ref={secondaryInputRef}
                type="file"
                accept="image/*"
                onChange={handleSecondaryFileChange}
                className="hidden"
              />

              {!selectedFile ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isDisabled}
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-700 transition-colors hover:border-gray-900 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="text-xl">📸</span>
                    <span className="text-xs font-semibold">Tomar foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isDisabled}
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-700 transition-colors hover:border-gray-900 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="text-xl">🖼️</span>
                    <span className="text-xs font-semibold">Galería / archivo</span>
                  </button>
                </div>
              ) : (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    Nueva foto principal
                  </p>
                  <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                    {previewUrl && (
                      <img
                        key={previewUrl}
                        src={previewUrl}
                        alt="Vista previa de la nueva foto"
                        onError={handlePreviewError}
                        className="h-40 w-full object-contain"
                      />
                    )}
                    {isProcessing ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/80 px-4 text-center backdrop-blur-xs">
                        <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
                        <span className="text-[11px] font-semibold text-gray-700">
                          Mejorando imagen y recortando fondo...{' '}
                          {mainStudio.progress}%
                        </span>
                        <div className="h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-gray-200">
                          <div
                            className="h-full rounded-full bg-gray-900 transition-all duration-300"
                            style={{
                              width: `${Math.min(100, Math.max(0, mainStudio.progress))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-x-2 bottom-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => cameraInputRef.current?.click()}
                          disabled={isDisabled}
                          className="flex-1 rounded-lg bg-gray-900/85 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs disabled:opacity-50 cursor-pointer"
                        >
                          Volver a tomar
                        </button>
                        <button
                          type="button"
                          onClick={() => galleryInputRef.current?.click()}
                          disabled={isDisabled}
                          className="flex-1 rounded-lg bg-white/90 py-1.5 text-[11px] font-semibold text-gray-900 backdrop-blur-xs disabled:opacity-50 cursor-pointer"
                        >
                          Elegir otra
                        </button>
                      </div>
                    )}
                  </div>

                  {mainStudio.cutoutPreviewUrl && (
                    <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => mainStudio.setShowCutout(true)}
                        disabled={isDisabled}
                        className={`rounded-lg px-2 py-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                          mainStudio.showCutout
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        Con fondo recortado
                      </button>
                      <button
                        type="button"
                        onClick={() => mainStudio.setShowCutout(false)}
                        disabled={isDisabled}
                        className={`rounded-lg px-2 py-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                          !mainStudio.showCutout
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        Usar foto original
                      </button>
                    </div>
                  )}
                </div>
              )}

              <label className="flex cursor-pointer select-none items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
                <input
                  type="checkbox"
                  checked={removeBg}
                  disabled={isDisabled}
                  onChange={(event) =>
                    handleToggleRemoveBg(event.target.checked)
                  }
                  className="h-4 w-4 rounded border-gray-300 text-gray-900"
                />
                <span>Quitar fondo automáticamente</span>
              </label>

              {mainStudio.warning && (
                <p
                  role="status"
                  className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800"
                >
                  {mainStudio.warning}
                </p>
              )}

              {/* Foto secundaria opcional (detalle / ángulo adicional) */}
              <div className="border-t border-gray-100 pt-3">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Foto secundaria / detalle — opcional
                </p>

                {displaySecondaryUrl ? (
                  <div className="relative h-36 overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                    <img
                      src={displaySecondaryUrl}
                      alt={`Foto secundaria de ${productName}`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-2 bottom-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => secondaryInputRef.current?.click()}
                        disabled={isBusy}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-gray-900/85 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden />
                        Reemplazar
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveSecondary}
                        disabled={isBusy}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-white/90 py-1.5 text-[11px] font-semibold text-gray-900 backdrop-blur-xs disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden />
                        Quitar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => secondaryInputRef.current?.click()}
                    disabled={isBusy}
                    className="flex h-20 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-600 transition-colors hover:border-gray-900 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden />
                    <span className="text-xs font-semibold text-gray-900">
                      Agregar foto secundaria
                    </span>
                    <span className="text-[10px] text-gray-500">
                      Se muestra en el detalle del producto
                    </span>
                  </button>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-gray-500">
                Al guardar, las fotos anteriores reemplazadas o eliminadas se
                eliminarán automáticamente para liberar espacio.
              </p>

              {isProcessing && (
                <div
                  role="status"
                  className="flex flex-col gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
                    Mejorando imagen y recortando fondo... {mainStudio.progress}%
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full rounded-full bg-gray-900 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(0, mainStudio.progress))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {isBusy && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700"
                >
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
                  {status === 'uploading'
                    ? 'Subiendo nuevas imágenes...'
                    : 'Guardando...'}
                </div>
              )}

              {(error || mainStudio.error) && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {error || mainStudio.error}
                </p>
              )}
            </div>
          )}
        </div>

        {status !== 'success' && (
          <div className="flex gap-2 border-t border-gray-100 pt-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={isBusy}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="flex-1"
              isLoading={isBusy}
              disabled={!hasAnyChange || isDisabled}
              onClick={handleSave}
            >
              {status === 'uploading'
                ? 'Subiendo imágenes...'
                : status === 'saving'
                  ? 'Guardando...'
                  : 'Guardar fotos'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
