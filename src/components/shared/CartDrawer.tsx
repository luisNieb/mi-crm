'use client'

import { useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { createPendingOrderAction } from '@/src/modules/orders/order.actions'
import { trackStoreEventAction } from '@/src/app/actions/store.actions'
import { CartSummary, StoreWholesaleConfig } from '@/src/lib/watsapp'
import { getBusinessPreset } from '@/src/config/business-presets'

interface CartDrawerProps {
  storeId: string
  wholesaleConfig: StoreWholesaleConfig
  summary: CartSummary
  isOpen: boolean
  primaryColor: string
  option1Label: string
  option2Label: string
  customerNote: string
  onCustomerNoteChange: (val: string) => void
  onOpen: () => void
  onClose: () => void
  onUpdateQuantity: (
    productId: string,
    color: string,
    size: string,
    delta: number
  ) => void
  onClear: () => void
}

export function CartDrawer({
  storeId,
  wholesaleConfig,
  summary,
  isOpen,
  primaryColor,
  option1Label,
  option2Label,
  customerNote,
  onCustomerNoteChange,
  onOpen,
  onClose,
  onUpdateQuantity,
  onClear,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)

  const preset = getBusinessPreset(wholesaleConfig.businessType)
  const retailLabel = wholesaleConfig.retailPriceLabel || 'Menudeo'
  const wholesaleLabel = wholesaleConfig.wholesalePriceLabel || 'Mayoreo'
  const isFood = wholesaleConfig.businessType === 'FOOD'
  const trimmedNote = wholesaleConfig.enableOrderNotes ? customerNote.trim() : ''

  const handleSendWhatsAppOrder = async () => {
    if (!customerName.trim() || customerName.trim().length < 2) {
      setOrderError('Por favor escribe tu nombre antes de enviar el pedido.')
      return
    }

    if (summary.items.length === 0) return

    setOrderError(null)
    setIsSubmittingOrder(true)

    try {
      const total = summary.finalTotal
      const isWholesale = summary.isWholesaleUnlocked

      // 1. Registrar el pedido en la tienda y obtener folio consecutivo.
      //    En alimentos nace "Por preparar"; en retail queda "Por confirmar".
      const res = await createPendingOrderAction({
        storeId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        isWholesale,
        totalAmount: total,
        notes: trimmedNote || undefined,
        items: summary.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          color: item.color,
          size: item.size,
          quantity: item.quantity,
          unitPrice: item.appliedUnitPrice,
        })),
      })

      if ('error' in res) {
        setOrderError(res.error ?? 'No se pudo registrar el pedido.')
        return
      }

      const folioLabel = res.folio ? ` #${res.folio}` : ''

      // 2. Construir mensaje de WhatsApp con folio, etiquetas dinámicas y nota
      const lines = summary.items.map((i) => {
        const itemTier = i.isWholesaleItem ? wholesaleLabel : retailLabel
        return `• ${i.quantity}x ${i.productName} (${i.color}, ${i.size}) [${itemTier}] - $${(
          i.appliedUnitPrice * i.quantity
        ).toLocaleString('es-MX')}`
      })

      const message = [
        `Hola *${wholesaleConfig.storeName}*, soy *${customerName.trim()}*.`,
        `Te envío mi ${isFood ? 'comanda' : 'pedido'}${folioLabel} (${
          isWholesale ? wholesaleLabel : retailLabel
        }):`,
        '',
        ...lines,
        '',
        ...(trimmedNote ? [`*Nota:* ${trimmedNote}`, ''] : []),
        `*Total estimado: $${total.toLocaleString('es-MX')} MXN*`,
      ].join('\n')

      void trackStoreEventAction(storeId, 'WHATSAPP_CLICK')

      const cleanPhone = wholesaleConfig.whatsappNumber.replace(/\D/g, '')
      const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`

      onClear()
      onClose()
      window.open(waUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : 'No se pudo registrar el pedido.'
      )
    } finally {
      setIsSubmittingOrder(false)
    }
  }

  if (summary.totalPieces === 0) return null

  return (
    <>
      {/* Barra flotante inferior persistente */}
      {!isOpen && (
        <div className="fixed bottom-4 inset-x-3 z-40 mx-auto max-w-2xl">
          <button
            type="button"
            onClick={onOpen}
            style={{ backgroundColor: primaryColor }}
            className="flex w-full flex-col rounded-2xl p-3.5 text-white shadow-xl active:scale-[0.99] transition-transform cursor-pointer"
          >
            {/* Indicador de progreso hacia tarifa por volumen */}
            <div className="mb-1.5 w-full rounded-lg bg-black/20 px-2.5 py-1 text-left text-xs font-medium">
              {summary.isWholesaleUnlocked ? '🎉 ' : '💡 '}
              {summary.progressMessage}
            </div>

            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-extrabold text-gray-900">
                  {summary.totalPieces}
                </span>
                <span className="text-sm font-bold">Ver mi pedido</span>
              </div>

              <div className="text-right">
                <span className="text-base font-extrabold">
                  ${summary.finalTotal.toLocaleString('es-MX')} MXN
                </span>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Modal / Drawer deslizable del pedido */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-xs">
          <div className="mx-auto flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-2xl">
            {/* Cabecera del carrito */}
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  Tu Pedido ({summary.totalPieces}{' '}
                  {summary.totalPieces === 1
                    ? isFood
                      ? 'producto'
                      : 'pieza'
                    : isFood
                      ? 'productos'
                      : 'piezas'}
                  )
                </h2>
                <p
                  className={`text-xs font-medium mt-0.5 ${
                    summary.isWholesaleUnlocked
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {summary.progressMessage}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer"
                aria-label="Cerrar carrito"
              >
                ✕
              </button>
            </div>

            {/* Lista de artículos */}
            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
              {summary.items.map((item) => {
                const isAtMaxStock =
                  typeof item.maxStock === 'number' &&
                  item.quantity >= item.maxStock

                return (
                  <div
                    key={`${item.productId}-${item.color}-${item.size}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-gray-900">
                        {item.productName}
                      </h3>
                      <p className="text-xs text-gray-500">
                        {option1Label}: {item.color} · {option2Label}: {item.size}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span className="font-bold text-gray-900">
                          ${item.appliedUnitPrice.toLocaleString('es-MX')} c/u
                        </span>
                        {item.isWholesaleItem && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                            {wholesaleLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Controles - / + */}
                    <div className="flex flex-col items-center gap-0.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.color, item.size, -1)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-bold text-gray-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={isAtMaxStock}
                          title={
                            isAtMaxStock
                              ? `Máximo disponible: ${item.maxStock}`
                              : 'Agregar una unidad'
                          }
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.color, item.size, 1)
                          }
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 ${
                            isAtMaxStock
                              ? 'cursor-not-allowed opacity-40'
                              : 'cursor-pointer'
                          }`}
                        >
                          +
                        </button>
                      </div>
                      {typeof item.maxStock === 'number' && (
                        <span className="text-[10px] text-gray-400">
                          Máx. {item.maxStock}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}

              {/* Nota opcional del comprador (solo si la tienda la tiene activa) */}
              {wholesaleConfig.enableOrderNotes && (
                <div className="mt-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {isFood
                      ? 'Instrucciones de preparación o recolección (opcional)'
                      : 'Nota para la tienda (opcional)'}
                  </label>
                  <input
                    type="text"
                    placeholder={preset.orderNotesPlaceholder}
                    value={customerNote}
                    onChange={(e) => onCustomerNoteChange(e.target.value)}
                    className="h-10 w-full rounded-xl border border-gray-300 px-3 text-sm text-gray-900"
                  />
                </div>
              )}
            </div>

            {/* Resumen de totales y botón de WhatsApp */}
            <div className="border-t border-gray-200 bg-gray-50 px-5 py-4">
              {summary.totalSavings > 0 && (
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-emerald-700">
                  <span>Ahorro ({wholesaleLabel.toLowerCase()}):</span>
                  <span>-${summary.totalSavings.toLocaleString('es-MX')} MXN</span>
                </div>
              )}

              <div className="mb-3.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">
                  Total estimado:
                </span>
                <span className="text-xl font-extrabold text-gray-900">
                  ${summary.finalTotal.toLocaleString('es-MX')} MXN
                </span>
              </div>

              {/* Datos del cliente para registrar el pedido */}
              <div className="flex flex-col gap-2 border-t border-gray-100 pt-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Tu nombre *"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-xs font-medium text-gray-900 placeholder:text-gray-400"
                  />
                  <input
                    type="tel"
                    placeholder="Tu WhatsApp (opcional)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-xs font-medium text-gray-900 placeholder:text-gray-400"
                  />
                </div>
                {orderError && (
                  <p className="text-[11px] font-medium text-red-600">
                    {orderError}
                  </p>
                )}
              </div>

              <div className="mt-3 flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClear}
                  disabled={isSubmittingOrder}
                >
                  Vaciar
                </Button>
                <Button
                  type="button"
                  variant="whatsapp"
                  fullWidth
                  size="lg"
                  onClick={handleSendWhatsAppOrder}
                  disabled={isSubmittingOrder}
                >
                  {isSubmittingOrder
                    ? 'Registrando pedido...'
                    : 'Enviar pedido por WhatsApp'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}