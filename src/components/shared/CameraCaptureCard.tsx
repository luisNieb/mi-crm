'use client'

import { useRef } from 'react'

interface CameraCaptureCardProps {
  previewUrl: string | null
  itemLabel?: string
  removeBg: boolean
  onToggleRemoveBg: (next: boolean) => void
  onSelectFile: (file: File) => void
}

export function CameraCaptureCard({
  previewUrl,
  itemLabel = 'producto',
  removeBg,
  onToggleRemoveBg,
  onSelectFile,
}: CameraCaptureCardProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) onSelectFile(file)
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-bold text-gray-900">1. Foto del {itemLabel}</h2>
        <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={removeBg}
            onChange={(e) => onToggleRemoveBg(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-gray-900"
          />
          <span>Quitar fondo automáticamente</span>
        </label>
      </div>

      {/* Inputs ocultos: uno abre cámara trasera directa, otro la galería */}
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
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="flex h-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 text-gray-700 hover:border-gray-900 hover:bg-gray-100 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="text-3xl">📸</span>
            <span className="text-sm font-semibold text-gray-900">
              Tomar foto con cámara
            </span>
            <span className="text-xs text-gray-500">
              Ideal en lugar bien iluminado
            </span>
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="h-10 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            O elegir de la galería
          </button>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
          <img
            src={previewUrl}
            alt="Vista previa del producto"
            className="h-64 w-full object-contain"
          />
          <div className="absolute bottom-2.5 inset-x-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex-1 rounded-xl bg-gray-900/85 py-2 text-xs font-semibold text-white backdrop-blur-xs cursor-pointer"
            >
              Volver a tomar
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex-1 rounded-xl bg-white/90 py-2 text-xs font-semibold text-gray-900 backdrop-blur-xs cursor-pointer"
            >
              Cambiar foto
            </button>
          </div>
        </div>
      )}
    </section>
  )
}