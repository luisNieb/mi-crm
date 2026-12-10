'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import {
  FlyerProductItem,
  FlyerStoreInfo,
  generateStoryFlyerBlob,
} from './flyer.generator'
import { Button } from '@/src/components/ui/Button'

interface StoryFlyerModalProps {
  store: FlyerStoreInfo
  products: FlyerProductItem[]
  onClose: () => void
}

export function StoryFlyerModal({
  store,
  products,
  onClose,
}: StoryFlyerModalProps) {
  const hasAnyWholesale = products.some((p) => p.wholesalePrice > 0)
  const [showWholesale, setShowWholesale] = useState(hasAnyWholesale)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pngBlob, setPngBlob] = useState<Blob | null>(null)
  const [filename, setFilename] = useState<string>(
    `flyer-historia-${store.slug}.png`
  )
  const [isGenerating, setIsGenerating] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const wholesaleLabel = store.wholesalePriceLabel?.trim() || 'Mayoreo'
  const isFood = store.businessType === 'FOOD'
  const itemSingular = isFood ? 'producto' : 'modelo'
  const itemPlural = isFood ? 'productos' : 'modelos'

  useEffect(() => {
    let isMounted = true

    const origin =
      typeof window !== 'undefined' ? window.location.origin : ''
    const catalogUrl = `${origin}/${store.slug}`

    generateStoryFlyerBlob(store, products, catalogUrl, showWholesale)
      .then((res) => {
        if (!isMounted) return
        setPreviewUrl(res.dataUrl)
        setPngBlob(res.blob)
        setFilename(res.filename)
      })
      .catch((err) => {
        if (!isMounted) return
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo generar el flyer para historia.'
        )
      })
      .finally(() => {
        if (isMounted) setIsGenerating(false)
      })

    return () => {
      isMounted = false
    }
  }, [store, products, showWholesale])

  const handleDownload = () => {
    if (!previewUrl) return
    const link = document.createElement('a')
    link.href = previewUrl
    link.download = filename
    link.click()
  }

  const handleShare = async () => {
    if (!pngBlob) return

    const file = new File([pngBlob], filename, { type: 'image/png' })
    const origin =
      typeof window !== 'undefined' ? window.location.origin : ''
    const shareText = isFood
      ? `✨ Especiales disponibles en ${store.name}. Haz tu pedido aquí: ${origin}/${store.slug}`
      : `✨ ${
          products.length === 1 ? 'Disponible' : 'Novedades disponibles'
        } en ${store.name}. Haz tu pedido aquí: ${origin}/${store.slug}`

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `Catálogo ${store.name}`,
          text: shareText,
        })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }

    handleDownload()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[94dvh] w-full max-w-md flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              🎨 Flyer para Historia / Estado
            </h3>
            <p className="text-[11px] text-gray-500">
              Formato vertical 1080×1920 ({Math.min(products.length, 4)}{' '}
              {products.length === 1 ? itemSingular : itemPlural})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Opción rápida para mostrar u ocultar precio secundario (solo si algún producto lo tiene) */}
        {hasAnyWholesale && (
          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2">
            <span className="text-xs font-semibold text-gray-700">
              Mostrar etiqueta de {wholesaleLabel}
            </span>
            <input
              type="checkbox"
              checked={showWholesale}
              onChange={(e) => {
                setIsGenerating(true)
                setError(null)
                setShowWholesale(e.target.checked)
              }}
              className="h-4 w-4 rounded border-gray-300 text-gray-900 cursor-pointer"
            />
          </div>
        )}

        {/* Vista previa del Canvas */}
        <div className="my-3 flex-1 overflow-y-auto rounded-xl border border-gray-200 bg-gray-900 p-3 flex items-center justify-center">
          {error ? (
            <p className="py-8 text-center text-xs font-medium text-red-400">
              {error}
            </p>
          ) : isGenerating || !previewUrl ? (
            <div className="py-16 text-center text-xs text-gray-300">
              Diseñando flyer en alta resolución...
            </div>
          ) : (
            <Image
              src={previewUrl}
              alt="Vista previa de flyer para historia"
              width={1080}
              height={1920}
              unoptimized
              className="max-h-[54dvh] w-auto rounded-lg shadow-lg object-contain"
            />
          )}
        </div>

        {/* Botones de acción */}
        <div className="flex gap-2 border-t border-gray-100 pt-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={!previewUrl || isGenerating}
            onClick={handleDownload}
          >
            Descargar PNG
          </Button>
          <Button
            type="button"
            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            disabled={!pngBlob || isGenerating}
            onClick={handleShare}
          >
            Compartir Estado
          </Button>
        </div>
      </div>
    </div>
  )
}