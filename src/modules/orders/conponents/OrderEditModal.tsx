'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { OrderItemInput } from '../order.schema'
import { updateOrderDetailsAction } from '../order.actions'
import { Button } from '@/src/components/ui/Button'
import { formatSelectedAddonsInline } from '@/src/lib/addons'

export interface CatalogProductOption {
  id: string
  name: string
  retailPrice: number
  wholesalePrice: number
  variants: { color: string; sizes: { size: string }[] }[]
}

export interface EditableOrder {
  id: string
  folio: number
  customerName: string
  customerPhone: string | null
  isWholesale: boolean
  totalAmount: number
  notes: string | null
  items: OrderItemInput[]
}

export function OrderEditModal({
  order,
  catalogProducts,
  onClose,
}: {
  order: EditableOrder
  catalogProducts: CatalogProductOption[]
  onClose: () => void
}) {
  const router = useRouter()
  const [customerName, setCustomerName] = useState(order.customerName)
  const [customerPhone, setCustomerPhone] = useState(order.customerPhone || '')
  const [notes, setNotes] = useState(order.notes || '')
  const [items, setItems] = useState<OrderItemInput[]>(structuredClone(order.items))
  const [totalAmount, setTotalAmount] = useState<string>(String(order.totalAmount))
  const [selectedNewProductId, setSelectedNewProductId] = useState<string>(
    catalogProducts[0]?.id || ''
  )
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const recalculateSum = (nextItems: OrderItemInput[]) => {
    const sum = nextItems.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0)
    setTotalAmount(String(sum))
  }

  const updateItemQty = (idx: number, delta: number) => {
    const next = items
      .map((item, i) =>
        i === idx ? { ...item, quantity: item.quantity + delta } : item
      )
      .filter((item) => item.quantity > 0)
    setItems(next)
    recalculateSum(next)
  }

  const updateItemField = (
    idx: number,
    field: 'color' | 'size' | 'unitPrice',
    value: string | number
  ) => {
    const next = items.map((item, i) =>
      i === idx ? { ...item, [field]: value } : item
    )
    setItems(next)
    if (field === 'unitPrice') recalculateSum(next)
  }

  const handleAddCatalogProduct = () => {
    const prod = catalogProducts.find((p) => p.id === selectedNewProductId)
    if (!prod) return
    const firstVariant = prod.variants[0]
    const firstSize = firstVariant?.sizes[0]
    const unitPrice = order.isWholesale ? prod.wholesalePrice : prod.retailPrice

    const next: OrderItemInput[] = [
      ...items,
      {
        productId: prod.id,
        productName: prod.name,
        color: firstVariant?.color || 'Único',
        size: firstSize?.size || 'Unitalla',
        quantity: 1,
        unitPrice,
      },
    ]
    setItems(next)
    recalculateSum(next)
  }

  const handleSave = () => {
    setError(null)
    const numericTotal = parseFloat(totalAmount)
    if (Number.isNaN(numericTotal) || numericTotal < 0) {
      setError('Ingresa un monto total válido.')
      return
    }

    startTransition(async () => {
      const res = await updateOrderDetailsAction({
        orderId: order.id,
        customerName,
        customerPhone: customerPhone.trim() || null,
        totalAmount: numericTotal,
        notes: notes.trim() || null,
        items,
      })

      if (res.error) {
        setError(res.error)
        return
      }

      router.refresh()
      onClose()
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <h3 className="text-sm font-extrabold text-gray-900">
            Editar Pedido #{order.folio}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="my-3 flex-1 overflow-y-auto flex flex-col gap-3">
          {/* Datos del cliente */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold text-gray-600">
                Cliente
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 h-9 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-600">
                Teléfono WhatsApp
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Ej. 4451234567"
                className="mt-1 h-9 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
              />
            </div>
          </div>

          {/* Partidas del pedido */}
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold text-gray-600">
              Artículos ({items.reduce((a, b) => a + b.quantity, 0)} pzas)
            </span>
            {items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-gray-200 bg-gray-50 p-2.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-gray-900">
                      {item.productName}
                    </p>
                    {item.selectedAddons && item.selectedAddons.length > 0 && (
                      <p className="mt-0.5 text-[10px] font-semibold text-sky-700">
                        {formatSelectedAddonsInline(
                          item.selectedAddons.filter(
                            (addon) =>
                              typeof addon.name === 'string' &&
                              typeof addon.price === 'number'
                          ) as Array<{ name: string; price: number }>
                        )}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateItemQty(idx, -1)}
                      className="h-6 w-6 rounded border border-gray-300 bg-white text-xs font-bold text-gray-800 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold text-gray-900">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(idx, 1)}
                      className="h-6 w-6 rounded border border-gray-300 bg-white text-xs font-bold text-gray-800 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    value={item.color}
                    onChange={(e) => updateItemField(idx, 'color', e.target.value)}
                    placeholder="Color"
                    className="h-8 rounded-lg border border-gray-300 bg-white px-2 text-[11px] text-gray-900"
                  />
                  <input
                    type="text"
                    value={item.size}
                    onChange={(e) => updateItemField(idx, 'size', e.target.value)}
                    placeholder="Talla"
                    className="h-8 rounded-lg border border-gray-300 bg-white px-2 text-[11px] text-gray-900"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) =>
                      updateItemField(
                        idx,
                        'unitPrice',
                        parseFloat(e.target.value || '0')
                      )
                    }
                    placeholder="Precio c/u"
                    className="h-8 rounded-lg border border-gray-300 bg-white px-2 text-[11px] font-semibold text-gray-900"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Agregar artículo extra del catálogo */}
          {catalogProducts.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-gray-300 p-2">
              <select
                value={selectedNewProductId}
                onChange={(e) => setSelectedNewProductId(e.target.value)}
                className="h-9 flex-1 rounded-lg border border-gray-300 bg-white px-2 text-xs text-gray-900"
              >
                {catalogProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (${order.isWholesale ? p.wholesalePrice : p.retailPrice})
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddCatalogProduct}
              >
                + Agregar
              </Button>
            </div>
          )}

          {/* Monto final editable + Notas */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold text-gray-700">
                Monto total final ($ MXN)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-extrabold text-gray-900"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-700">
                Nota interna (envío / pago)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Pagó transferencia + envío"
                className="mt-1 h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="mb-2 text-xs font-medium text-red-600">{error}</p>
        )}

        <div className="flex gap-2 border-t border-gray-100 pt-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="flex-1"
            isLoading={isPending}
            onClick={handleSave}
          >
            Guardar cambios
          </Button>
        </div>
      </div>
    </div>
  )
}