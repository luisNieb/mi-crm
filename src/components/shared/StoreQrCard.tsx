'use client'

import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { Button } from '@/src/components/ui/Button'

interface StoreQrCardProps {
  storeSlug: string
  storeName: string
  primaryColor: string
}

export function StoreQrCard({
  storeSlug,
  storeName,
  primaryColor,
}: StoreQrCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [catalogUrl, setCatalogUrl] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const fullUrl = `${window.location.origin}/${storeSlug}`
    setCatalogUrl(fullUrl)

    if (canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, fullUrl, {
        width: 240,
        margin: 2,
        color: {
          dark: primaryColor || '#111827',
          light: '#FFFFFF',
        },
      }).catch(console.error)
    }
  }, [storeSlug, primaryColor])

  const handleDownloadPng = async () => {
    if (!catalogUrl) return
    // Generamos una versión de alta resolución (800px) para impresión nítida
    const highResDataUrl = await QRCode.toDataURL(catalogUrl, {
      width: 800,
      margin: 2,
      color: {
        dark: primaryColor || '#111827',
        light: '#FFFFFF',
      },
    })

    const link = document.createElement('a')
    link.href = highResDataUrl
    link.download = `qr-catalogo-${storeSlug}.png`
    link.click()
  }

  const handleCopyUrl = async () => {
    if (!catalogUrl) return
    await navigator.clipboard.writeText(catalogUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col items-center text-center gap-3">
      <div className="w-full text-left">
        <h2 className="text-sm font-bold text-gray-900">
          Código QR de tu Catálogo
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Imprímelo para tu mostrador o compártelo para que tus clientes entren directo.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-3 shadow-xs">
        <canvas ref={canvasRef} className="mx-auto block" />
        <p className="mt-1.5 text-[11px] font-bold text-gray-800">{storeName}</p>
      </div>

      {catalogUrl && (
        <p className="w-full truncate rounded-lg bg-gray-50 px-3 py-1.5 text-xs font-mono text-gray-600">
          {catalogUrl}
        </p>
      )}

      <div className="flex w-full gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          fullWidth
          onClick={handleCopyUrl}
        >
          {copied ? '✓ Enlace copiado' : 'Copiar enlace'}
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          fullWidth
          onClick={handleDownloadPng}
        >
          Descargar QR (PNG)
        </Button>
      </div>
    </section>
  )
}