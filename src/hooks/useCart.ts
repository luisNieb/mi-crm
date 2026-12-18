'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { buildWhatsAppOrderUrl, CartItem, evaluateCartWholesale, StoreWholesaleConfig } from '../lib/watsapp'
import { getAddonsKey } from '../lib/addons'
import { trackStoreEventAction } from '../app/actions/store.actions'

function clampToStock(quantity: number, maxStock?: number) {
  if (typeof maxStock !== 'number') return Math.max(0, quantity)
  return Math.max(0, Math.min(quantity, maxStock))
}

export function useCart(storeId: string, storeSlug: string, config: StoreWholesaleConfig) {
  const storageKey = `catalogo_cart_${storeSlug}`
  const [items, setItems] = useState<CartItem[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [customerNote, setCustomerNote] = useState('')
  const [hydrated, setHydrated] = useState(false)

  // Cargar carrito guardado en el dispositivo del comprador
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          setItems(
            (parsed as CartItem[])
              .map((item) => ({
                ...item,
                quantity: clampToStock(item.quantity, item.maxStock),
              }))
              .filter((item) => item.quantity > 0)
          )
        }
      }
    } catch {
      // Ignorar errores de almacenamiento privado
    } finally {
      setHydrated(true)
    }
  }, [storageKey])
  /* eslint-enable react-hooks/set-state-in-effect */

  // Sincronizar cambios en localStorage
  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(items))
    } catch {
      // Ignorar si el navegador bloquea storage
    }
  }, [items, storageKey, hydrated])

  const addItem = useCallback((newItem: Omit<CartItem, 'quantity'>, quantity = 1) => {
    const nextAddonsKey = getAddonsKey(newItem.selectedAddons)
    setItems((prev) => {
      const existingIndex = prev.findIndex(
        (i) =>
          i.productId === newItem.productId &&
          i.color === newItem.color &&
          i.size === newItem.size &&
          getAddonsKey(i.selectedAddons) === nextAddonsKey
      )

      if (existingIndex > -1) {
        const updated = [...prev]
        const existing = updated[existingIndex]
        const limit = newItem.maxStock

        updated[existingIndex] = {
          ...existing,
          maxStock: limit,
          quantity: clampToStock(existing.quantity + quantity, limit),
        }
        return updated
      }

      const nextQuantity = clampToStock(quantity, newItem.maxStock)
      if (nextQuantity <= 0) return prev

      return [...prev, { ...newItem, quantity: nextQuantity }]
    })
  }, [])

  const updateQuantity = useCallback(
    (
      productId: string,
      color: string,
      size: string,
      delta: number,
      addonsKey = ''
    ) => {
      setItems((prev) =>
        prev
          .map((item) => {
            if (
              item.productId === productId &&
              item.color === color &&
              item.size === size &&
              getAddonsKey(item.selectedAddons) === addonsKey
            ) {
              return {
                ...item,
                quantity: clampToStock(item.quantity + delta, item.maxStock),
              }
            }
            return item
          })
          .filter((item) => item.quantity > 0)
      )
    },
    []
  )

  const clearCart = useCallback(() => {
    setItems([])
    setCustomerNote('')
    setIsOpen(false)
  }, [])

  // Evaluación automática de precios menudeo vs mayoreo
  const summary = useMemo(
    () => evaluateCartWholesale(items, config),
    [items, config]
  )

  // Generar enlace prellenado y registrar clic de conversión
  const sendOrderToWhatsApp = useCallback(() => {
    if (summary.items.length === 0) return

    const { url } = buildWhatsAppOrderUrl(items, config, customerNote)

    // Registrar clic en segundo plano sin frenar la apertura de WhatsApp
    void trackStoreEventAction(storeId, 'WHATSAPP_CLICK')

    window.open(url, '_blank', 'noopener,noreferrer')
  }, [items, config, customerNote, summary.items.length, storeId])

  return {
    items,
    summary,
    isOpen,
    setIsOpen,
    customerNote,
    setCustomerNote,
    addItem,
    updateQuantity,
    clearCart,
    sendOrderToWhatsApp,
  }
}