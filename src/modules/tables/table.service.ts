import {
  MEXICO_TIME_ZONE,
  getMexicoDateKey,
} from '@/src/lib/date-mx'
import type {
  TableBoardTable,
  TableSessionDTO,
  TableSessionItemDTO,
} from './table.types'

export interface TableBoardSummary {
  available: number
  occupied: number
  billRequested: number
  activeConsumptionTotal: number
}

export interface SessionRoundGroup {
  roundNumber: number
  items: TableSessionItemDTO[]
  subtotal: number
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Suma únicamente las partidas que no fueron canceladas. */
export function calculateSessionTotal(
  items: Array<Pick<TableSessionItemDTO, 'quantity' | 'unitPrice' | 'status'>>
): number {
  return roundCurrency(
    items.reduce((total, item) => {
      if (item.status === 'CANCELLED') return total
      return total + Math.max(0, item.quantity) * Math.max(0, item.unitPrice)
    }, 0)
  )
}

/** Agrupa las partidas por ronda y calcula el subtotal de cada ronda. */
export function groupSessionItemsByRound(
  items: TableSessionItemDTO[]
): SessionRoundGroup[] {
  const groups = new Map<number, TableSessionItemDTO[]>()

  for (const item of items) {
    const round = groups.get(item.roundNumber) ?? []
    round.push(item)
    groups.set(item.roundNumber, round)
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a - b)
    .map(([roundNumber, roundItems]) => ({
      roundNumber,
      items: roundItems,
      subtotal: calculateSessionTotal(roundItems),
    }))
}

export function calculateTableBoardSummary(
  tables: TableBoardTable[]
): TableBoardSummary {
  let available = 0
  let occupied = 0
  let billRequested = 0
  let activeConsumptionTotal = 0

  for (const table of tables) {
    if (table.status === 'AVAILABLE' && !table.session) {
      available += 1
    } else if (table.status === 'OCCUPIED') {
      occupied += 1
    } else if (table.status === 'BILL_REQUESTED') {
      billRequested += 1
    }

    if (
      table.session &&
      (table.session.status === 'OPEN' ||
        table.session.status === 'BILL_REQUESTED')
    ) {
      activeConsumptionTotal += table.session.total
    }
  }

  return {
    available,
    occupied,
    billRequested,
    activeConsumptionTotal: roundCurrency(activeConsumptionTotal),
  }
}

export function canTableBeInactive(status: string): boolean {
  return status !== 'OCCUPIED' && status !== 'BILL_REQUESTED'
}

/**
 * Genera las siguientes etiquetas "Mesa N" disponibles.
 * Omite cualquier nombre ya existente y respeta el máximo de 30 por lote.
 */
export function generateNextTableNames(
  existingNames: string[],
  count: number
): string[] {
  const limit = Math.max(0, Math.min(30, Math.floor(count)))
  if (limit === 0) return []

  const taken = new Set(
    existingNames.map((name) => name.trim().toLocaleLowerCase('es-MX'))
  )
  const generated: string[] = []
  let candidate = 1

  while (generated.length < limit && candidate < 100000) {
    const name = `Mesa ${candidate}`
    if (!taken.has(name.toLocaleLowerCase('es-MX'))) {
      generated.push(name)
      taken.add(name.toLocaleLowerCase('es-MX'))
    }
    candidate += 1
  }

  return generated
}

/** Tiempo transcurrido legible (ej. "12 min", "1 h 05 min"). */
export function formatElapsedTime(
  openedAt: string | Date,
  now: number | Date = Date.now()
): string {
  const startMs =
    openedAt instanceof Date ? openedAt.getTime() : new Date(openedAt).getTime()
  const nowMs = now instanceof Date ? now.getTime() : now
  const diffMs = Math.max(0, nowMs - startMs)
  const totalMinutes = Math.floor(diffMs / 60000)

  if (totalMinutes < 1) return 'Menos de 1 min'
  if (totalMinutes < 60) return `${totalMinutes} min`

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${hours} h ${String(minutes).padStart(2, '0')} min`
}

/** Hora de apertura formateada en la zona operativa de México. */
export function formatMexicoTime(openedAt: string | Date): string {
  const date =
    openedAt instanceof Date ? openedAt : new Date(openedAt)
  if (Number.isNaN(date.getTime())) return '--:--'

  return new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

/** Fecha/hora local de México para etiquetas del panel de cuenta. */
export function formatMexicoDateTime(openedAt: string | Date): string {
  const date =
    openedAt instanceof Date ? openedAt : new Date(openedAt)
  if (Number.isNaN(date.getTime())) return ''

  const time = new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)

  return `${getMexicoDateKey(date)} · ${time}`
}

export function serializeSession(
  session: {
    id: string
    storeId: string
    tableId: string
    guestName: string | null
    guestsCount: number
    status: TableSessionDTO['status']
    notes: string | null
    openedByName: string | null
    openedAt: Date
    closedAt: Date | null
    items: Array<{
      id: string
      productId: string
      variantId: string | null
      productName: string
      variantLabel: string | null
      quantity: number
      unitPrice: number
      roundNumber: number
      notes: string | null
      status: TableSessionItemDTO['status']
      createdAt: Date
    }>
  }
): TableSessionDTO {
  const items: TableSessionItemDTO[] = session.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    productName: item.productName,
    variantLabel: item.variantLabel,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    roundNumber: item.roundNumber,
    notes: item.notes,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
  }))

  return {
    id: session.id,
    storeId: session.storeId,
    tableId: session.tableId,
    guestName: session.guestName,
    guestsCount: session.guestsCount,
    status: session.status,
    notes: session.notes,
    openedByName: session.openedByName,
    openedAt: session.openedAt.toISOString(),
    closedAt: session.closedAt ? session.closedAt.toISOString() : null,
    items,
    total: calculateSessionTotal(items),
  }
}
