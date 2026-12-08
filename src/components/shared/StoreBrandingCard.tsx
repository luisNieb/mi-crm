'use client'

import { HEADER_PRESETS } from '@/src/lib/header-presets'
import { useRef } from 'react'


const PRESET_COLORS = [
  '#111827', // Negro Carbón
  '#E11D48', // Rosa Carmesí
  '#2563EB', // Azul Rey
  '#059669', // Verde Esmeralda
  '#7C3AED', // Morado Intenso
  '#D97706', // Ámbar Dorado
]

export interface CloudBannerOption {
  id: string
  name: string
  categoryHint: string
  imageUrl: string
}

interface StoreBrandingCardProps {
  storeName: string
  primaryColor: string
  logoUrl: string | null
  isUploadingLogo: boolean
  headerBanner: string
  cloudBanners?: CloudBannerOption[]
  onChangeBanner: (presetId: string) => void
  onChangeColor: (hex: string) => void
  onUploadLogo: (file: File) => void
  onRemoveLogo: () => void
}

export function StoreBrandingCard({
  storeName,
  primaryColor,
  logoUrl,
  isUploadingLogo,
  headerBanner,
  cloudBanners,
  onChangeBanner,
  onChangeColor,
  onUploadLogo,
  onRemoveLogo,
}: StoreBrandingCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-4">
      <h2 className="text-sm font-bold text-gray-900">
        Apariencia de tu Catálogo
      </h2>

      {/* 1. Logotipo */}
      <div className="flex items-center gap-3.5">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={storeName}
            className="h-16 w-16 rounded-2xl border border-gray-200 object-cover bg-gray-50"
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
            }}
            className="hidden"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUploadingLogo}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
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
                className="text-xs text-red-600 hover:underline cursor-pointer"
              >
                Quitar
              </button>
            )}
          </div>
          <span className="text-[11px] text-gray-500">
            Aparecerá en la cabecera y al compartir tu enlace.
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
                className={`h-9 w-9 rounded-full transition-transform cursor-pointer ${
                  selected
                    ? 'scale-110 ring-2 ring-offset-2 ring-gray-900'
                    : 'opacity-85 hover:opacity-100'
                }`}
              />
            )
          })}

          <label className="flex h-9 items-center gap-1.5 rounded-full border border-gray-300 px-2.5 text-xs font-medium text-gray-700 cursor-pointer">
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

      {/* 3. Selector de estilo de cabecera (Patrones CSS + Portadas Cloudinary) */}
      <div className="flex flex-col gap-3 border-t border-gray-100 pt-3">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-gray-700">
            Diseño de cabecera con tu color de marca
          </span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {HEADER_PRESETS.map((preset) => {
              const isSelected = headerBanner === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeBanner(preset.id)}
                  className={`group overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-gray-900 ring-2 ring-gray-900/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div
                    style={{ backgroundColor: primaryColor }}
                    className="relative h-14 w-full overflow-hidden"
                  >
                    <div
                      style={preset.patternStyle}
                      className={`absolute inset-0 ${preset.patternClass || ''}`}
                    />
                    {preset.imageUrl && (
                      <img
                        src={preset.imageUrl}
                        alt={preset.label}
                        className="relative h-full w-full object-cover"
                      />
                    )}
                    <div className={`absolute inset-0 ${preset.overlayClass}`} />
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 z-10 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-gray-900 shadow-2xs">
                        ✓
                      </span>
                    )}
                  </div>

                  <div className="bg-white p-2">
                    <p className="truncate text-xs font-semibold text-gray-900">
                      {preset.label}
                    </p>
                    <p className="text-[10px] text-gray-500">
                      {preset.categoryHint}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Portadas fotográficas subidas en /admin (Cloudinary) */}
        {cloudBanners && cloudBanners.length > 0 && (
          <div className="flex flex-col gap-2 pt-1">
            <span className="text-xs font-medium text-gray-700">
              Portadas fotográficas disponibles
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {cloudBanners.map((banner) => {
                const bannerKey = `cloud:${banner.id}`
                const isSelected = headerBanner === bannerKey
                return (
                  <button
                    key={banner.id}
                    type="button"
                    onClick={() => onChangeBanner(bannerKey)}
                    className={`group overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-gray-900 ring-2 ring-gray-900/20'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="relative h-14 w-full overflow-hidden bg-gray-900">
                      <img
                        src={banner.imageUrl}
                        alt={banner.name}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/40 to-black/25" />
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 z-10 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-gray-900 shadow-2xs">
                          ✓
                        </span>
                      )}
                    </div>
                    <div className="bg-white p-2">
                      <p className="truncate text-xs font-semibold text-gray-900">
                        {banner.name}
                      </p>
                      <p className="text-[10px] text-gray-500">
                        {banner.categoryHint}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}