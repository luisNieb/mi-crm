'use client'

import { useRef } from 'react'

const PRESET_COLORS = [
  '#111827', // Negro Carbón
  '#E11D48', // Rosa Carmesí
  '#2563EB', // Azul Rey
  '#059669', // Verde Esmeralda
  '#7C3AED', // Morado Intenso
  '#D97706', // Ámbar Dorado
]

interface StoreBrandingCardProps {
  storeName: string
  primaryColor: string
  logoUrl: string | null
  isUploadingLogo: boolean
  onChangeColor: (hex: string) => void
  onUploadLogo: (file: File) => void
  onRemoveLogo: () => void
}

export function StoreBrandingCard({
  storeName,
  primaryColor,
  logoUrl,
  isUploadingLogo,
  onChangeColor,
  onUploadLogo,
  onRemoveLogo,
}: StoreBrandingCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <h2 className="text-sm font-bold text-gray-900">
        Logotipo y color de marca
      </h2>

      {/* 1. Logotipo */}
      <div className="flex items-center gap-3.5">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={storeName}
            className="h-16 w-16 rounded-2xl border border-gray-200 bg-gray-50 object-cover"
          />
        ) : (
          <div
            style={{ backgroundColor: primaryColor }}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold uppercase text-white"
          >
            {storeName.slice(0, 2) || 'TI'}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onUploadLogo(file)
              e.target.value = ''
            }}
            className="hidden"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUploadingLogo}
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            >
              {isUploadingLogo
                ? 'Subiendo...'
                : logoUrl
                  ? 'Cambiar logo'
                  : 'Subir logotipo'}
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={onRemoveLogo}
                className="cursor-pointer text-xs text-red-600 hover:underline"
              >
                Quitar
              </button>
            )}
          </div>
          <span className="text-[11px] text-gray-500">
            Aparecerá en la cabecera del catálogo y al compartir tu enlace.
          </span>
        </div>
      </div>

      {/* 2. Selector de color de marca */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-gray-700">
          Color principal
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          {PRESET_COLORS.map((hex) => {
            const selected = primaryColor.toLowerCase() === hex.toLowerCase()
            return (
              <button
                key={hex}
                type="button"
                aria-label={`Color ${hex}`}
                onClick={() => onChangeColor(hex)}
                style={{ backgroundColor: hex }}
                className={`h-9 w-9 cursor-pointer rounded-full transition-transform ${
                  selected
                    ? 'scale-110 ring-2 ring-gray-900 ring-offset-2'
                    : 'opacity-85 hover:opacity-100'
                }`}
              />
            )
          })}

          <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-gray-300 px-2.5 text-xs font-medium text-gray-700">
            <span>Otro</span>
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => onChangeColor(e.target.value)}
              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </div>
      </div>
    </section>
  )
}
