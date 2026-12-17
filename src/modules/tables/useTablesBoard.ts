'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

import { useOrdersSync } from '@/src/hooks/useOrdersSync'
import { resolveUnitPrice } from '@/src/lib/pricing'
import {
  getAddonsUnitTotal,
  roundAddonMoney,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'
import {
  addItemsToTableSessionAction,
  cancelTableAccountAction,
  cancelTableItemAction,
  moveTableSessionAction,
  openTableSessionAction,
  requestTableBillAction,
} from './table.actions'
import {
  calculateTableBoardSummary,
  calculateSessionTotal,
} from './table.service'
import {
  getTableAvailableCombos,
  type TableProductCombo,
} from './table.product'
import { notifyOrdersChanged } from '@/src/modules/orders/useOrderNotifications'
import type {
  CheckoutTableSessionResult,
  TableBoardTable,
  TableProduct,
  TableSessionDTO,
  TablesBoardData,
} from './table.types'

export type TableBoardModalType = 'open' | 'add' | 'bill'

export interface TableCartLine {
  key: string
  productId: string
  productName: string
  color: string
  size: string
  variantLabel: string | null
  quantity: number
  unitPrice: number
  selectedAddons: SelectedAddonSnapshot[]
  addonsTotal: number
  notes: string
  maxStock?: number
}

export function useTablesBoard(data: TablesBoardData) {
  const router = useRouter()
  const [tables, setTables] = useState<TableBoardTable[]>(data.tables)
  const [now, setNow] = useState<number>(() => Date.now())
  const [activeModal, setActiveModal] = useState<{
    type: TableBoardModalType
    tableId: string
  } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRequestingBill, setIsRequestingBill] = useState(false)
  const [cancellingItemId, setCancellingItemId] = useState<string | null>(
    null
  )
  const [isCancellingAccount, setIsCancellingAccount] = useState(false)
  const [isMovingTable, setIsMovingTable] = useState(false)

  // Formulario de apertura de mesa
  const [guestName, setGuestName] = useState('')
  const [guestsCount, setGuestsCount] = useState('1')
  const [tableNotes, setTableNotes] = useState('')

  // Selector y carrito para agregar productos a una ronda
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [selectorProduct, setSelectorProduct] = useState<TableProduct | null>(
    null
  )
  const [cart, setCart] = useState<TableCartLine[]>([])
  const lineCounter = useRef(1)

  // Mantiene el tablero sincronizado con cocina/barra y los demás pedidos.
  useOrdersSync({ continuousPolling: true })

  // Sincroniza el estado local cuando el Server Component entrega datos frescos.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setTables(data.tables)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [data.tables])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 30000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!feedback) return
    const timeout = window.setTimeout(() => setFeedback(null), 2600)
    return () => window.clearTimeout(timeout)
  }, [feedback])

  const summary = useMemo(
    () => calculateTableBoardSummary(tables),
    [tables]
  )

  const activeTable = activeModal
    ? tables.find((table) => table.id === activeModal.tableId) ?? null
    : null

  const categories = useMemo(() => {
    const unique = new Set<string>()
    data.products.forEach((product) => {
      if (product.category) unique.add(product.category)
    })
    return Array.from(unique)
  }, [data.products])

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return data.products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'ALL' || product.category === selectedCategory
      if (!matchesCategory) return false
      if (!normalizedSearch) return true
      return product.name.toLowerCase().includes(normalizedSearch)
    })
  }, [data.products, search, selectedCategory])

  const cartTotal = useMemo(
    () =>
      calculateSessionTotal(
        cart.map((line) => ({
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          status: 'PENDING_KITCHEN' as const,
        }))
      ),
    [cart]
  )

  const cartPieces = useMemo(
    () => cart.reduce((total, line) => total + line.quantity, 0),
    [cart]
  )

  const resetOpenForm = () => {
    setGuestName('')
    setGuestsCount('1')
    setTableNotes('')
  }

  const resetCart = () => {
    setCart([])
    setSearch('')
    setSelectedCategory('ALL')
    setSelectorProduct(null)
  }

  const openModal = (type: TableBoardModalType, tableId: string) => {
    setActionError(null)
    if (type === 'open') resetOpenForm()
    if (type === 'add') resetCart()
    setActiveModal({ type, tableId })
  }

  const closeModal = () => {
    if (isSubmitting) return
    setActiveModal(null)
    setActionError(null)
    setSelectorProduct(null)
  }

  const updateTableSession = (
    tableId: string,
    session: TableBoardTable['session'],
    status?: TableBoardTable['status']
  ) => {
    setTables((previous) =>
      previous.map((table) =>
        table.id === tableId
          ? {
              ...table,
              session: session ?? table.session,
              status: status ?? table.status,
            }
          : table
      )
    )
  }

  const submitOpenTable = async (tableId: string) => {
    if (isSubmitting) return
    setActionError(null)

    const parsedGuests = Number.parseInt(guestsCount, 10)
    if (!Number.isFinite(parsedGuests) || parsedGuests < 1) {
      setActionError('Indica al menos 1 persona.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await openTableSessionAction({
        tableId,
        guestName: guestName.trim() || null,
        guestsCount: parsedGuests,
        notes: tableNotes.trim() || null,
      })

      if ('error' in result) {
        setActionError(result.error)
        return
      }

      updateTableSession(
        tableId,
        result.session,
        result.tableStatus
      )
      setActiveModal(null)
      resetOpenForm()
      setFeedback('Mesa abierta')
      router.refresh()
    } catch {
      setActionError('No se pudo abrir la mesa. Revisa tu conexión.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const addComboToCart = (
    product: TableProduct,
    combo: TableProductCombo,
    selectedAddons: SelectedAddonSnapshot[] = []
  ) => {
    const key = `line-${lineCounter.current++}`
    const variantLabel =
      product.variants.length > 0
        ? `${combo.color} · ${combo.size}`
        : null
    const addonsUnitTotal = getAddonsUnitTotal(selectedAddons)
    const baseUnitPrice = resolveUnitPrice({
      basePrice: product.retailPrice,
      wholesalePrice: product.wholesalePrice,
      quantity: 1,
      variantPriceOverride: combo.priceOverride ?? null,
      qualifiesWholesale: false,
    }).unitPrice

    setCart((previous) => [
      ...previous,
      {
        key,
        productId: product.id,
        productName: product.name,
        color: combo.color,
        size: combo.size,
        variantLabel,
        quantity: 1,
        unitPrice: roundAddonMoney(baseUnitPrice + addonsUnitTotal),
        selectedAddons,
        addonsTotal: addonsUnitTotal,
        notes: '',
        maxStock: combo.stock,
      },
    ])
  }

  const handleProductTap = (product: TableProduct) => {
    const combos = getTableAvailableCombos(product, data.trackStock)
    if (combos.length === 0) {
      setFeedback(`"${product.name}" está agotado.`)
      return
    }
    const hasAddons = (product.addons ?? []).some(
      (addon) => addon.isAvailable !== false
    )
    if (combos.length === 1 && !hasAddons) {
      addComboToCart(product, combos[0])
      setFeedback(`+1 ${product.name}`)
      return
    }
    setSelectorProduct(product)
  }

  const updateCartQuantity = (key: string, delta: number) => {
    setCart((previous) =>
      previous
        .map((line) => {
          if (line.key !== key) return line
          const limit =
            typeof line.maxStock === 'number'
              ? line.maxStock
              : Number.POSITIVE_INFINITY
          return {
            ...line,
            quantity: Math.max(
              0,
              Math.min(line.quantity + delta, limit)
            ),
          }
        })
        .filter((line) => line.quantity > 0)
    )
  }

  const updateCartNotes = (key: string, notes: string) => {
    setCart((previous) =>
      previous.map((line) =>
        line.key === key ? { ...line, notes } : line
      )
    )
  }

  const removeCartLine = (key: string) => {
    setCart((previous) => previous.filter((line) => line.key !== key))
  }

  const submitAddItems = async (sessionId: string, tableId: string) => {
    if (isSubmitting) return
    setActionError(null)

    if (cart.length === 0) {
      setActionError('Agrega al menos un producto antes de enviar la ronda.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await addItemsToTableSessionAction({
        sessionId,
        items: cart.map((line) => ({
          productId: line.productId,
          color: line.color,
          size: line.size,
          quantity: line.quantity,
          notes: line.notes.trim() || null,
          selectedAddons: line.selectedAddons.map((addon) => ({
            id: addon.id,
          })),
        })),
      })

      if ('error' in result) {
        setActionError(result.error)
        return
      }

      updateTableSession(tableId, result.session)
      resetCart()
      setActiveModal(null)
      setFeedback(`Ronda #${result.roundNumber} enviada`)
      notifyOrdersChanged()
      router.refresh()
    } catch {
      setActionError(
        'No se pudo agregar el consumo a la cuenta. Revisa tu conexión.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const requestBill = async (
    tableId: string,
    sessionId: string
  ): Promise<TableSessionDTO | null> => {
    if (isRequestingBill) return null
    setActionError(null)
    setIsRequestingBill(true)

    try {
      const result = await requestTableBillAction(sessionId)
      if ('error' in result) {
        setActionError(result.error)
        return null
      }

      updateTableSession(tableId, result.session, result.tableStatus)
      setFeedback('Cuenta pedida · pre-cuenta lista')
      router.refresh()
      return result.session
    } catch {
      setActionError(
        'No se pudo solicitar la pre-cuenta. Revisa tu conexión.'
      )
      return null
    } finally {
      setIsRequestingBill(false)
    }
  }

  const cancelItem = async (
    tableId: string,
    itemId: string,
    reason: string | null
  ): Promise<boolean> => {
    if (cancellingItemId) return false
    setActionError(null)
    setCancellingItemId(itemId)

    try {
      const result = await cancelTableItemAction({ itemId, reason })
      if ('error' in result) {
        setActionError(result.error)
        return false
      }

      updateTableSession(tableId, result.session)
      setFeedback('Partida cancelada · stock reintegrado')
      router.refresh()
      return true
    } catch {
      setActionError(
        'No se pudo cancelar la partida. Revisa tu conexión.'
      )
      return false
    } finally {
      setCancellingItemId(null)
    }
  }

  const cancelAccount = async (tableId: string): Promise<boolean> => {
    if (isCancellingAccount) return false
    setActionError(null)
    setIsCancellingAccount(true)

    try {
      const result = await cancelTableAccountAction({ tableId })
      if ('error' in result) {
        setActionError(result.error)
        return false
      }

      setTables((previous) =>
        previous.map((table) =>
          table.id === result.tableId
            ? { ...table, status: 'AVAILABLE', session: null }
            : table
        )
      )
      setActiveModal((previous) =>
        previous && previous.tableId === result.tableId ? null : previous
      )
      setFeedback(
        result.releasedEmptyAccount
          ? 'Mesa liberada'
          : 'Cuenta cancelada · mesa liberada'
      )
      notifyOrdersChanged()
      router.refresh()
      return true
    } catch {
      setActionError(
        'No se pudo liberar la mesa. Revisa tu conexión e intenta de nuevo.'
      )
      return false
    } finally {
      setIsCancellingAccount(false)
    }
  }

  const applyCheckoutResult = (
    result: Extract<CheckoutTableSessionResult, { success: true }>
  ) => {
    setActionError(null)
    setTables((previous) =>
      previous.map((table) =>
        table.id === result.tableId
          ? {
              ...table,
              status: result.tableStatus,
              session: result.sessionClosed
                ? null
                : result.session ?? table.session,
            }
          : table
      )
    )
    if (result.sessionClosed) {
      setActiveModal((previous) =>
        previous && previous.tableId === result.tableId ? null : previous
      )
    }
    setFeedback(
      result.sessionClosed
        ? 'Cuenta liquidada · mesa liberada'
        : `Pago parcial registrado · saldo $${result.remainingBalance.toLocaleString('es-MX')}`
    )
    router.refresh()
  }

  const moveSession = async (
    sourceTableId: string,
    targetTableId: string,
    sessionId: string
  ): Promise<boolean> => {
    if (isMovingTable) return false
    setActionError(null)
    setIsMovingTable(true)

    try {
      const result = await moveTableSessionAction({
        sessionId,
        targetTableId,
      })
      if ('error' in result) {
        setActionError(result.error)
        return false
      }

      setTables((previous) =>
        previous.map((table) => {
          if (table.id === result.sourceTableId) {
            return { ...table, session: null, status: 'AVAILABLE' }
          }
          if (table.id === result.targetTableId) {
            return {
              ...table,
              session: result.session,
              status: result.targetTableStatus,
            }
          }
          return table
        })
      )
      setActiveModal((previous) =>
        previous && previous.tableId === result.sourceTableId
          ? { ...previous, tableId: result.targetTableId }
          : previous
      )
      setFeedback(`Mesa movida a ${result.targetTableName}`)
      router.refresh()
      return true
    } catch {
      setActionError(
        'No se pudo cambiar la mesa de la cuenta. Revisa tu conexión.'
      )
      return false
    } finally {
      setIsMovingTable(false)
    }
  }

  return {
    tables,
    summary,
    now,
    activeModal,
    activeTable,
    actionError,
    resetActionError: () => setActionError(null),
    feedback,
    isSubmitting,
    isRequestingBill,
    cancellingItemId,
    isCancellingAccount,
    isMovingTable,
    requestBill,
    cancelItem,
    cancelAccount,
    applyCheckoutResult,
    moveSession,
    openModal,
    closeModal,
    guestName,
    setGuestName,
    guestsCount,
    setGuestsCount,
    tableNotes,
    setTableNotes,
    submitOpenTable,
    search,
    setSearch,
    selectedCategory,
    setSelectedCategory,
    categories,
    filteredProducts,
    selectorProduct,
    setSelectorProduct,
    cart,
    cartTotal,
    cartPieces,
    handleProductTap,
    addComboToCart,
    updateCartQuantity,
    updateCartNotes,
    removeCartLine,
    resetCart,
    submitAddItems,
  }
}
