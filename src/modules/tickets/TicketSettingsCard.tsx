'use client'

import { useEffect, useState } from 'react'

import {
  connectBluetoothPrinter,
  isBluetoothPrintSupported,
  printBluetoothTestSlip,
} from './bluetooth.printer'
import type {
  StoreTicketSettings,
  TicketPaperWidth,
} from './ticket.types'

interface TicketSettingsCardProps {
  storeName?: string
  paperWidth: TicketPaperWidth
  showLogo: boolean
  footerMessage: string
  onChangePaperWidth: (value: TicketPaperWidth) => void
  onChangeShowLogo: (value: boolean) => void
  onChangeFooterMessage: (value: string) => void
}

type BluetoothCardStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'printing'
  | 'sent'
  | 'error'

export function TicketSettingsCard({
  storeName,
  paperWidth,
  showLogo,
  footerMessage,
  onChangePaperWidth,
  onChangeShowLogo,
  onChangeFooterMessage,
}: TicketSettingsCardProps) {
  const [bluetoothSupported, setBluetoothSupported] = useState(false)
  const [bluetoothStatus, setBluetoothStatus] =
    useState<BluetoothCardStatus>('idle')
  const [bluetoothMessage, setBluetoothMessage] = useState<string | null>(null)

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setBluetoothSupported(isBluetoothPrintSupported())
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  const isBluetoothBusy =
    bluetoothStatus === 'connecting' || bluetoothStatus === 'printing'

  const buildTestSettings = (): StoreTicketSettings => ({
    name: storeName?.trim() || 'Mi tienda',
    logoUrl: null,
    address: null,
    whatsappNumber: null,
    businessType: null,
    option1Label: 'Color',
    option2Label: 'Talla',
    retailPriceLabel: 'Menudeo',
    wholesalePriceLabel: 'Mayoreo',
    brandColor: '#111827',
    ticketPaperWidth: paperWidth,
    ticketFooterMessage: footerMessage.trim() || null,
    showLogoOnTicket: showLogo,
  })

  const handleBluetoothConnect = async () => {
    if (!bluetoothSupported || isBluetoothBusy) return
    setBluetoothMessage(null)
    setBluetoothStatus('connecting')
    try {
      const { deviceName } = await connectBluetoothPrinter()
      setBluetoothStatus('connected')
      setBluetoothMessage(
        deviceName
          ? `Impresora conectada: ${deviceName}`
          : 'Impresora lista para imprimir.'
      )
    } catch (error) {
      setBluetoothStatus('error')
      setBluetoothMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo conectar con la impresora Bluetooth.'
      )
    }
  }

  const handlePrintTestSlip = async () => {
    if (!bluetoothSupported || isBluetoothBusy) return
    setBluetoothMessage(null)
    setBluetoothStatus('printing')
    try {
      await printBluetoothTestSlip(buildTestSettings(), paperWidth)
      setBluetoothStatus('sent')
      setBluetoothMessage('Ticket de prueba enviado a la impresora.')
    } catch (error) {
      setBluetoothStatus('error')
      setBluetoothMessage(
        error instanceof Error
          ? error.message
          : 'No se pudo imprimir el ticket de prueba.'
      )
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Configuración de tickets
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Define cómo se imprimen tus tickets térmicos y comprobantes para
          clientes. Aplica a ventas, comandas, precuentas y cortes de caja.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
        <p className="text-xs font-bold text-gray-900">Ancho de papel</p>
        <p className="mt-0.5 text-[11px] text-gray-500">
          Elige el tamaño de tu impresora térmica (58 mm para formatos compactos
          o 80 mm para impresión estándar).
        </p>
        <div
          role="group"
          aria-label="Ancho de papel para tickets"
          className="mt-2 grid grid-cols-2 gap-2"
        >
          {(['58mm', '80mm'] as const).map((width) => {
            const active = paperWidth === width
            return (
              <button
                key={width}
                type="button"
                aria-pressed={active}
                onClick={() => onChangePaperWidth(width)}
                className={`h-11 cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {width === '58mm' ? '58 mm · Compacto' : '80 mm · Estándar'}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
        <div>
          <p className="text-xs font-bold text-gray-900">
            Mostrar logo en el ticket
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Usa el logo de tu tienda en la parte superior de los tickets
            impresos y digitales.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showLogo}
          aria-label="Mostrar logo en el ticket"
          onClick={() => onChangeShowLogo(!showLogo)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
            showLogo ? 'bg-gray-900' : 'bg-gray-200'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              showLogo ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div>
        <label
          htmlFor="ticket-footer-message"
          className="mb-1 block text-xs font-bold text-gray-900"
        >
          Mensaje al pie del ticket (opcional)
        </label>
        <textarea
          id="ticket-footer-message"
          value={footerMessage}
          onChange={(event) => onChangeFooterMessage(event.target.value)}
          maxLength={180}
          rows={2}
          placeholder="Ej. ¡Gracias por su compra! Vuelva pronto."
          className="w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
        />
        <p className="mt-1 text-[11px] text-gray-500">
          Aparece al final de los tickets de venta y cortes. Máximo 180
          caracteres.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-gray-900">
              Impresora Bluetooth
            </p>
            <p className="mt-0.5 text-[11px] text-gray-500">
              Conecta una impresora térmica compatible desde este dispositivo
              para imprimir tickets sin cables.
            </p>
          </div>
          {bluetoothStatus === 'connected' && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              Conectada
            </span>
          )}
        </div>

        {!bluetoothSupported ? (
          <p className="mt-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] text-gray-600">
            Este navegador no permite impresión por Bluetooth. Puedes usar la
            impresión estándar del sistema desde cualquier ticket.
          </p>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={isBluetoothBusy}
                onClick={() => void handleBluetoothConnect()}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-sky-200 bg-sky-50 px-3 text-[11px] font-bold text-sky-800 transition-colors hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bluetoothStatus === 'connecting'
                  ? 'Conectando...'
                  : 'Conectar / Probar impresora'}
              </button>
              <button
                type="button"
                disabled={isBluetoothBusy}
                onClick={() => void handlePrintTestSlip()}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-gray-300 bg-white px-3 text-[11px] font-bold text-gray-800 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {bluetoothStatus === 'printing'
                  ? 'Imprimiendo...'
                  : 'Imprimir ticket de prueba'}
              </button>
            </div>

            <p
              aria-live="polite"
              className={`mt-2 min-h-4 text-[11px] ${
                bluetoothStatus === 'error'
                  ? 'font-semibold text-red-600'
                  : bluetoothStatus === 'connected' || bluetoothStatus === 'sent'
                    ? 'font-semibold text-emerald-700'
                    : 'text-gray-500'
              }`}
            >
              {bluetoothMessage ||
                'La primera vez el navegador te pedirá elegir tu impresora.'}
            </p>
          </>
        )}
      </div>
    </section>
  )
}
