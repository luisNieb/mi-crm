'use client'

import { useEffect, useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { generateReceiptPngBlob, ReceiptOrderData, ReceiptStoreInfo } from './teceipt.generator'

interface ReceiptPreviewModalProps {
  store: ReceiptStoreInfo
  order: ReceiptOrderData
  onClose: () => void
}

export function ReceiptPreviewModal({
  store,
  order,
  onClose,
}: ReceiptPreviewModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pngBlob, setPngBlob] = useState<Blob | null>(null)
  const [filename, setFilename] = useState<string>(
    `nota-remision-${order.folio}.png`
  )
  const [error, setError] = useState<string | null>(null)

  // En alimentos una orden "Por preparar" se imprime como comanda de cocina,
  // no como nota de remisión al cliente.
  const isComanda = order.status === 'PREPARING'

  useEffect(() => {
    let isMounted = true

    generateReceiptPngBlob(store, order)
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
            : 'No se pudo generar la nota de remisión.'
        )
      })

    return () => {
      isMounted = false
    }
  }, [store, order])

  const handleDownload = () => {
    if (!previewUrl) return
    const link = document.createElement('a')
    link.href = previewUrl
    link.download = filename
    link.click()
  }

  const handleShareWhatsApp = async () => {
    if (!pngBlob) return

    const file = new File([pngBlob], filename, { type: 'image/png' })
    const shareText = isComanda
      ? `Comanda #${order.folio} de ${store.name}.`
      : `Hola ${order.customerName}, aquí tienes tu nota de remisión #${order.folio} de ${store.name}. ¡Gracias por tu compra!`

    // En navegadores móviles con Web Share API nivel 2 adjunta directo la imagen PNG
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `${isComanda ? 'Comanda' : 'Nota de Remisión'} #${order.folio}`,
          text: shareText,
        })
        return
      } catch (err) {
        // Si el usuario cancela el diálogo nativo no hacemos nada
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }

    // Respaldo en escritorio: descarga el PNG y abre WhatsApp del cliente si tiene teléfono
    handleDownload()
    if (order.customerPhone) {
      const cleanPhone = order.customerPhone.replace(/\D/g, '')
      if (cleanPhone.length >= 10) {
        window.open(
          `https://wa.me/${cleanPhone}?text=${encodeURIComponent(shareText)}`,
          '_blank',
          'noopener,noreferrer'
        )
      }
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              {isComanda ? '🍳 Comanda' : '🧾 Nota de Remisión'} #{order.folio}
            </h3>
            <p className="text-[11px] text-gray-500">
              {isComanda
                ? `Ticket para cocina/barra · ${order.customerName}`
                : `Comprobante listo para enviar a ${order.customerName}`}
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

        <div className="my-3 flex-1 overflow-y-auto rounded-xl border border-gray-200 bg-gray-100 p-2.5 flex items-center justify-center">
          {error ? (
            <p className="py-8 text-center text-xs font-medium text-red-600">
              {error}
            </p>
          ) : !previewUrl ? (
            <div className="py-12 text-center text-xs text-gray-500">
              Generando comprobante...
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={`${isComanda ? 'Comanda' : 'Nota de remisión'} #${order.folio}`}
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
            onClick={handleShareWhatsApp}
          >
            {isComanda ? 'Compartir comanda' : 'Compartir WhatsApp'}
          </Button>
        </div>
      </div>
    </div>
  )
}