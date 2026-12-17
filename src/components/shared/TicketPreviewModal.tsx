'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { Bluetooth, Download, Printer, Share2 } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { generateTicketPngBlob } from '@/src/modules/receipt/teceipt.generator'
import {
  isBluetoothPrintSupported,
  printEscPosOverBluetooth,
} from '@/src/modules/tickets/bluetooth.printer'
import { buildEscPosTicket } from '@/src/modules/tickets/escpos.encoder'
import { sanitizeWhatsAppPhone } from '@/src/modules/tickets/ticket.formatters'
import type {
  StoreTicketSettings,
  TicketData,
  TicketPaperWidth,
} from '@/src/modules/tickets/ticket.types'
import { SaleReceiptTicket } from '@/src/modules/tickets/templates/SaleReceiptTicket'
import { KitchenComandaTicket } from '@/src/modules/tickets/templates/KitchenComandaTicket'
import { TablePrecheckTicket } from '@/src/modules/tickets/templates/TablePrecheckTicket'
import { ShiftReportTicket } from '@/src/modules/tickets/templates/ShiftReportTicket'

interface TicketPreviewModalProps {
  ticket: TicketData
  settings: StoreTicketSettings
  onClose: () => void
}

function getTicketModalTitle(ticket: TicketData): string {
  switch (ticket.kind) {
    case 'SALE':
      return `Ticket de venta ${ticket.folioLabel}`
    case 'COMANDA':
      return `Comanda ${ticket.folioLabel}`
    case 'PRECHECK':
      return `Precuenta · ${ticket.tableName}`
    case 'SHIFT_REPORT':
      return ticket.reportType === 'X'
        ? 'Corte X · Turno en vivo'
        : 'Corte Z · Turno cerrado'
  }
}

function getTicketModalHint(ticket: TicketData): string {
  switch (ticket.kind) {
    case 'SALE':
      return 'Listo para imprimir o enviar al cliente.'
    case 'COMANDA':
      return 'Hoja de preparación sin precios para cocina o barra.'
    case 'PRECHECK':
      return 'Resumen previo al cobro, sin valor de comprobante.'
    case 'SHIFT_REPORT':
      return 'Resumen del arqueo de caja del turno.'
  }
}

function getShareCaption(ticket: TicketData, storeName: string): string {
  switch (ticket.kind) {
    case 'SALE':
      return `Comprobante ${ticket.folioLabel} · ${storeName}`
    case 'COMANDA':
      return `Comanda ${ticket.folioLabel} · ${storeName}`
    case 'PRECHECK':
      return `Precuenta · ${ticket.tableName} · ${storeName}`
    case 'SHIFT_REPORT':
      return `Corte ${ticket.reportType} · ${storeName}`
  }
}

function getWhatsAppFallbackMessage(
  ticket: TicketData,
  storeName: string
): string {
  switch (ticket.kind) {
    case 'SALE':
      return `¡Hola! Te comparto tu comprobante ${ticket.folioLabel} de ${storeName}.`
    case 'COMANDA':
      return `Te comparto la comanda ${ticket.folioLabel} de ${storeName}.`
    case 'PRECHECK':
      return `Te comparto la precuenta de ${ticket.tableName} de ${storeName}.`
    case 'SHIFT_REPORT':
      return `Te comparto el corte ${ticket.reportType} de ${storeName}.`
  }
}

function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}

export function TicketPreviewModal({
  ticket,
  settings,
  onClose,
}: TicketPreviewModalProps) {
  const [paperWidth, setPaperWidth] = useState<TicketPaperWidth>(
    settings.ticketPaperWidth === '58mm' ? '58mm' : '80mm'
  )
  const [isDownloading, setIsDownloading] = useState(false)
  const [isSharing, setIsSharing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bluetoothSupported, setBluetoothSupported] = useState(false)
  const [bluetoothStatus, setBluetoothStatus] = useState<
    'idle' | 'connecting' | 'printing' | 'sent'
  >('idle')

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setBluetoothSupported(isBluetoothPrintSupported())
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  const isBluetoothBusy =
    bluetoothStatus === 'connecting' || bluetoothStatus === 'printing'

  const handleBluetoothPrint = async () => {
    if (!bluetoothSupported || isBluetoothBusy) return
    setError(null)
    setBluetoothStatus('connecting')
    try {
      const bytes = buildEscPosTicket(ticket, settings, { paperWidth })
      setBluetoothStatus('printing')
      await printEscPosOverBluetooth(bytes)
      setBluetoothStatus('sent')
    } catch (err) {
      setBluetoothStatus('idle')
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo imprimir por Bluetooth. Verifica tu impresora e inténtalo de nuevo.'
      )
    }
  }

  const handlePrint = () => {
    setError(null)
    window.requestAnimationFrame(() => {
      window.print()
    })
  }

  const handleDownload = async () => {
    setError(null)
    setIsDownloading(true)
    try {
      const result = await generateTicketPngBlob(ticket, settings, {
        paperWidth,
      })
      triggerPngDownload(result.dataUrl, result.filename)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo descargar la imagen del ticket.'
      )
    } finally {
      setIsDownloading(false)
    }
  }

  const handleWhatsApp = async () => {
    if (isSharing) return
    setError(null)
    setIsSharing(true)
    try {
      const result = await generateTicketPngBlob(ticket, settings, {
        paperWidth,
      })
      const file = new File([result.blob], result.filename, {
        type: 'image/png',
      })
      const caption = getShareCaption(ticket, settings.name)

      let canShareFiles = false
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function'
      ) {
        try {
          canShareFiles = navigator.canShare({ files: [file] })
        } catch {
          canShareFiles = false
        }
      }

      if (canShareFiles) {
        try {
          await navigator.share({
            files: [file],
            title: caption,
            text: caption,
          })
          return
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return
        }
      }

      // Escritorio o navegador sin compartir archivos: descarga la imagen y
      // abre WhatsApp con un mensaje breve para adjuntarla manualmente.
      triggerPngDownload(result.dataUrl, result.filename)
      const message = getWhatsAppFallbackMessage(ticket, settings.name)
      const phone =
        ticket.kind === 'SALE'
          ? sanitizeWhatsAppPhone(ticket.customerPhone)
          : ''
      const url = phone
        ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`
      const whatsappLink = document.createElement('a')
      whatsappLink.href = url
      whatsappLink.target = '_blank'
      whatsappLink.rel = 'noopener noreferrer'
      document.body.appendChild(whatsappLink)
      whatsappLink.click()
      whatsappLink.remove()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo preparar la imagen del ticket para compartir. Inténtalo de nuevo.'
      )
    } finally {
      setIsSharing(false)
    }
  }

  const paperStyle = {
    '--ticket-width': paperWidth === '58mm' ? '58mm' : '80mm',
  } as CSSProperties

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-preview-title"
        className="flex max-h-[95dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="ticket-preview-title"
              className="truncate text-sm font-extrabold text-gray-900 sm:text-base"
            >
              {getTicketModalTitle(ticket)}
            </h2>
            <p className="mt-0.5 text-[11px] text-gray-500">
              {getTicketModalHint(ticket)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de ticket"
            className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-5 py-2.5">
          <span className="text-[11px] font-semibold text-gray-600">
            Ancho de papel
          </span>
          <div
            role="group"
            aria-label="Ancho de papel térmico"
            className="flex items-center gap-1 rounded-xl bg-gray-200/75 p-1"
          >
            {(['58mm', '80mm'] as const).map((width) => (
              <button
                key={width}
                type="button"
                aria-pressed={paperWidth === width}
                onClick={() => {
                  setPaperWidth(width)
                  setBluetoothStatus('idle')
                }}
                className={`h-8 cursor-pointer rounded-lg px-3 text-[11px] font-bold transition-colors ${
                  paperWidth === width
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {width === '58mm' ? '58 mm' : '80 mm'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-gray-100 px-3 py-4">
          {error && (
            <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div
            id="ticket-print-root"
            data-paper-width={paperWidth}
            className="ticket-paper rounded-sm shadow-sm"
            style={paperStyle}
          >
            {ticket.kind === 'SALE' && (
              <SaleReceiptTicket ticket={ticket} settings={settings} />
            )}
            {ticket.kind === 'COMANDA' && (
              <KitchenComandaTicket ticket={ticket} settings={settings} />
            )}
            {ticket.kind === 'PRECHECK' && (
              <TablePrecheckTicket ticket={ticket} settings={settings} />
            )}
            {ticket.kind === 'SHIFT_REPORT' && (
              <ShiftReportTicket ticket={ticket} settings={settings} />
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-gray-200 bg-white px-4 py-3 sm:px-5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              size="md"
              className="w-full bg-gray-900 hover:bg-gray-800"
              onClick={handlePrint}
            >
              <Printer className="h-4 w-4 shrink-0" aria-hidden />
              Imprimir
            </Button>
            {bluetoothSupported && (
              <Button
                type="button"
                size="md"
                variant="outline"
                className="w-full border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
                isLoading={isBluetoothBusy}
                disabled={isBluetoothBusy}
                onClick={() => void handleBluetoothPrint()}
              >
                <Bluetooth className="h-4 w-4 shrink-0" aria-hidden />
                {bluetoothStatus === 'connecting'
                  ? 'Conectando...'
                  : bluetoothStatus === 'printing'
                    ? 'Imprimiendo...'
                    : 'Imprimir por Bluetooth'}
              </Button>
            )}
            <Button
              type="button"
              size="md"
              variant="outline"
              className="w-full border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              isLoading={isSharing}
              disabled={isSharing || isDownloading}
              onClick={() => void handleWhatsApp()}
            >
              <Share2 className="h-4 w-4 shrink-0" aria-hidden />
              Compartir por WhatsApp
            </Button>
            <Button
              type="button"
              size="md"
              variant="outline"
              className="w-full"
              isLoading={isDownloading}
              disabled={isDownloading || isSharing}
              onClick={() => void handleDownload()}
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden />
              Descargar imagen
            </Button>
          </div>

          <div aria-live="polite" className="min-h-4 text-center text-[11px]">
            {!bluetoothSupported ? (
              <span className="text-gray-400">
                Este navegador no permite imprimir por Bluetooth. Usa Imprimir o
                Descargar imagen.
              </span>
            ) : bluetoothStatus === 'connecting' ? (
              <span className="font-semibold text-sky-700">
                Conectando con la impresora...
              </span>
            ) : bluetoothStatus === 'printing' ? (
              <span className="font-semibold text-sky-700">
                Imprimiendo...
              </span>
            ) : bluetoothStatus === 'sent' ? (
              <span className="font-semibold text-emerald-700">
                Enviado a impresora
              </span>
            ) : (
              <span className="text-gray-400">
                Elige 58 mm u 80 mm según tu impresora térmica antes de
                imprimir.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
