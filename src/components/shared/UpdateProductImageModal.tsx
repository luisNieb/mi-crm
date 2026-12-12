'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { uploadProductPhoto } from '@/src/lib/cloudinary-upload'
import { updateProductImageAction } from '@/src/app/actions/product.actions'

interface UpdateProductImageModalProps {
  productId: string
  productName: string
  currentImageUrl: string
  onClose: () => void
  onSaved: (imageUrl: string) => void
}

type SaveStatus = 'idle' | 'uploading' | 'saving' | 'success'

const GENERIC_ERROR =
  'No pudimos actualizar la foto. Revisa tu conexión e intenta de nuevo.'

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

export function UpdateProductImageModal({
  productId,
  productName,
  currentImageUrl,
  onClose,
  onSaved,
}: UpdateProductImageModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [removeBg, setRemoveBg] = useState(false)
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const isBusy = status === 'uploading' || status === 'saving'

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleSelectFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Selecciona un archivo de imagen válido.')
      return
    }

    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setError(null)
    setStatus('idle')
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) handleSelectFile(file)
    event.target.value = ''
  }

  const handleSave = async () => {
    if (!selectedFile) {
      setError('Primero toma o selecciona una nueva foto.')
      return
    }

    setError(null)
    setStatus('uploading')

    try {
      const uploaded = await uploadProductPhoto(selectedFile, { removeBackground: removeBg })

      setStatus('saving')

      const result = await updateProductImageAction({
        productId,
        imageUrl: uploaded.processedImage,
        originalImage: uploaded.originalImage,
      })

      if (!result.success) {
        setError(result.error)
        setStatus('idle')
        return
      }

      setStatus('success')
      onSaved(result.imageUrl)
    } catch (err) {
      setError(friendlyError(err))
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
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="min-w-0">
            <h3
              id="update-product-image-title"
              className="truncate text-sm font-extrabold text-gray-900"
            >
              Cambiar foto del producto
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
                  ¡Foto actualizada!
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  La imagen anterior se eliminó de Cloudinary.
                </p>
              </div>
              <Button type="button" className="mt-1" onClick={onClose}>
                Cerrar
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  Foto actual
                </p>
                <div className="overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                  <img
                    src={currentImageUrl}
                    alt={`Foto actual de ${productName}`}
                    className="h-40 w-full object-contain"
                  />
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

              {!previewUrl ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isBusy}
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-700 transition-colors hover:border-gray-900 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="text-xl">📸</span>
                    <span className="text-xs font-semibold">Tomar foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isBusy}
                    className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-700 transition-colors hover:border-gray-900 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="text-xl">🖼️</span>
                    <span className="text-xs font-semibold">Galería / archivo</span>
                  </button>
                </div>
              ) : (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    Nueva foto
                  </p>
                  <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                    <img
                      src={previewUrl}
                      alt="Vista previa de la nueva foto"
                      className="h-40 w-full object-contain"
                    />
                    <div className="absolute inset-x-2 bottom-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        disabled={isBusy}
                        className="flex-1 rounded-lg bg-gray-900/85 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs disabled:opacity-50 cursor-pointer"
                      >
                        Volver a tomar
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        disabled={isBusy}
                        className="flex-1 rounded-lg bg-white/90 py-1.5 text-[11px] font-semibold text-gray-900 backdrop-blur-xs disabled:opacity-50 cursor-pointer"
                      >
                        Elegir otra
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <label className="flex cursor-pointer select-none items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
                <input
                  type="checkbox"
                  checked={removeBg}
                  disabled={isBusy}
                  onChange={(event) => setRemoveBg(event.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-gray-900"
                />
                <span>Quitar fondo IA</span>
              </label>

              <p className="text-[11px] leading-relaxed text-gray-500">
                Al guardar, la foto anterior se eliminará automáticamente de
                Cloudinary para liberar espacio.
              </p>

              {isBusy && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700"
                >
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
                  {status === 'uploading'
                    ? 'Subiendo nueva imagen...'
                    : 'Guardando...'}
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {error}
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
              disabled={!selectedFile}
              onClick={handleSave}
            >
              {status === 'uploading'
                ? 'Subiendo nueva imagen...'
                : status === 'saving'
                  ? 'Guardando...'
                  : 'Guardar foto'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
