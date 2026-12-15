'use client'

import { useEffect, useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import {
  generatePrecheckPngBlob,
  type PrecheckSessionData,
  type PrecheckStoreInfo,
} from './precheck.generator'

interface PrecheckPreviewModalProps {
  store: PrecheckStoreInfo
  session: PrecheckSessionData
  onClose: () => void
}

export function PrecheckPreviewModal({
  store,
  session,
  onClose,
}: PrecheckPreviewModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pngBlob, setPngBlob] = useState<Blob | null>(null)
  const [filename, setFilename] = useState('precuenta.png')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    generatePrecheckPngBlob(store, session)
      .then((result) => {
        if (!isMounted) return
        setPreviewUrl(result.dataUrl)
        setPngBlob(result.blob)
        setFilename(result.filename)
      })
      .catch((err) => {
        if (!isMounted) return
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo generar la pre-cuenta.'
        )
      })

    return () => {
      isMounted = false
    }
  }, [store, session])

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
    const shareText = `Pre-cuenta de ${session.tableName} de ${store.name}. No válido como comprobante de pago.`

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `Pre-cuenta · ${session.tableName}`,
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
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              🧾 Pre-cuenta · {session.tableName}
            </h3>
            <p className="text-[11px] text-gray-500">
              No válido como comprobante de pago
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
            aria-label="Cerrar pre-cuenta"
          >
            ✕
          </button>
        </div>

        <div className="my-3 flex flex-1 items-center justify-center overflow-y-auto rounded-xl border border-gray-200 bg-gray-100 p-2.5">
          {error ? (
            <p className="py-8 text-center text-xs font-medium text-red-600">
              {error}
            </p>
          ) : !previewUrl ? (
            <div className="py-12 text-center text-xs text-gray-500">
              Generando pre-cuenta...
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={`Pre-cuenta de ${session.tableName}`}
              className="w-full rounded-lg shadow-sm"
            />
          )}
        </div>

        <div className="flex gap-2 border-t border-gray-100 pt-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={!previewUrl}
            onClick={handleDownload}
          >
            Descargar PNG
          </Button>
          <Button
            type="button"
            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            disabled={!pngBlob}
            onClick={() => void handleShare()}
          >
            Compartir
          </Button>
        </div>
      </div>
    </div>
  )
}
