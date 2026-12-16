'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/src/components/ui/Button'
import { formatAiErrorMessage } from '@/src/lib/ai-errors'

interface GeneratedCopy {
  whatsappStatus: string
  whatsappBroadcast: string
  instagramCaption: string
}

interface SocialCopyModalProps {
  productId: string
  productName: string
  productImage: string | null
  onClose: () => void
}

export function SocialCopyModal({
  productId,
  productName,
  productImage,
  onClose,
}: SocialCopyModalProps) {
  const [copy, setCopy] = useState<GeneratedCopy | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<keyof GeneratedCopy | null>(null)

  const fetchCopy = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/ai/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })

      const data = await res.json()
      if (!res.ok) {
        const rawError =
          typeof data?.error === 'string' ? data.error.trim() : ''
        const shouldFormat =
          !rawError ||
          res.status >= 500 ||
          rawError.startsWith('{') ||
          rawError.startsWith('[')

        setError(shouldFormat ? formatAiErrorMessage(rawError) : rawError)
        return
      }

      setCopy(data.copy)
    } catch (err) {
      setError(formatAiErrorMessage(err))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    // Cargar el copy al abrir el modal es el comportamiento deseado.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchCopy()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId])

  const handleCopyText = async (key: keyof GeneratedCopy, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      setError('No se pudo copiar al portapapeles.')
    }
  }

  const handleShareWhatsApp = (text: string) => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {productImage ? (
              <img
                src={productImage}
                alt={productName}
                className="h-10 w-10 shrink-0 rounded-xl border border-gray-200 object-cover bg-gray-100"
              />
            ) : (
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-100 text-sm font-extrabold text-gray-500"
              >
                {productName.trim().charAt(0).toUpperCase() || '?'}
              </span>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold text-gray-900">
                ✨ Copy IA para Redes
              </h3>
              <p className="truncate text-[11px] text-gray-500">{productName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Contenido */}
        <div className="my-3 flex-1 overflow-y-auto flex flex-col gap-3">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-3 border-gray-900 border-t-transparent" />
              <p className="mt-3 text-xs font-semibold text-gray-700">
                Redactando textos con precios y tallas disponibles...
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
              <p className="text-xs font-medium text-red-700">{error}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={fetchCopy}
              >
                Reintentar
              </Button>
            </div>
          ) : (
            copy && (
              <>
                {/* 1. Estado de WhatsApp */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-900">
                      📱 Estado de WhatsApp
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleShareWhatsApp(copy.whatsappStatus)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Enviar WA
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText('whatsappStatus', copy.whatsappStatus)
                        }
                        className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                      >
                        {copiedKey === 'whatsappStatus'
                          ? '✓ Copiado'
                          : 'Copiar'}
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800">
                    {copy.whatsappStatus}
                  </p>
                </div>

                {/* 2. Difusión / Grupo WhatsApp */}
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-gray-800">
                      📣 Difusión / Grupo de Clientes
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleShareWhatsApp(copy.whatsappBroadcast)
                        }
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Enviar WA
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            'whatsappBroadcast',
                            copy.whatsappBroadcast
                          )
                        }
                        className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-800 hover:bg-gray-100 cursor-pointer"
                      >
                        {copiedKey === 'whatsappBroadcast'
                          ? '✓ Copiado'
                          : 'Copiar'}
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800">
                    {copy.whatsappBroadcast}
                  </p>
                </div>

                {/* 3. Instagram Post / Historia */}
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-indigo-950">
                      📸 Instagram Post / Historia
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('instagramCaption', copy.instagramCaption)
                      }
                      className="rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-900 hover:bg-indigo-50 cursor-pointer"
                    >
                      {copiedKey === 'instagramCaption'
                        ? '✓ Copiado'
                        : 'Copiar'}
                    </button>
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-gray-800">
                    {copy.instagramCaption}
                  </p>
                </div>
              </>
            )
          )}
        </div>

        {/* Pie */}
        <div className="flex gap-2 border-t border-gray-100 pt-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={isLoading}
            onClick={fetchCopy}
          >
            ↻ Regenerar
          </Button>
          <Button type="button" className="flex-1" onClick={onClose}>
            Listo
          </Button>
        </div>
      </div>
    </div>
  )
}