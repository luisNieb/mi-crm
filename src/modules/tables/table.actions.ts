'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { z } from 'zod'

import { TableStatus } from '@/src/generated/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { notifyLowStockIfNeeded } from '@/src/modules/notifications/low-stock.service'
import {
  generateNextTableNames,
  serializeSession,
} from './table.service'
import {
  prepareTableSessionItemsInTx,
  restoreCancelledTableItemStockInTx,
} from './table.stock.service'
import type {
  AddItemsToTableSessionInput,
  AddTableItemsResult,
  BulkCreateTablesResult,
  CancelTableItemInput,
  CancelTableItemResult,
  CreateStoreTableInput,
  DeleteTableResult,
  MarkTableRoundServedInput,
  MarkTableRoundServedResult,
  OpenTableSessionInput,
  OpenTableSessionResult,
  RequestTableBillResult,
  StoreTableSetupItem,
  TableMutationResult,
  UpdateStoreTableInput,
} from './table.types'

const CreateStoreTableSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre de la mesa.')
    .max(60, 'El nombre de la mesa es demasiado largo.'),
  capacity: z.coerce
    .number()
    .int('La capacidad debe ser un número entero.')
    .min(1, 'La capacidad mínima es 1 persona.')
    .max(100, 'La capacidad máxima es 100 personas.'),
})

const UpdateStoreTableSchema = CreateStoreTableSchema.extend({
  status: z.nativeEnum(TableStatus),
})

const BulkCreateStoreTablesSchema = z.coerce
  .number()
  .int('La cantidad debe ser un número entero.')
  .min(1, 'Genera al menos 1 mesa.')
  .max(30, 'Puedes generar máximo 30 mesas por lote.')

const OpenTableSessionSchema = z.object({
  tableId: z.string().min(1, 'Mesa inválida.'),
  guestName: z.string().trim().max(80, 'El nombre es demasiado largo.').optional().nullable(),
  guestsCount: z.coerce
    .number()
    .int('El número de personas debe ser entero.')
    .min(1, 'Debe haber al menos 1 persona.')
    .max(100, 'El número de personas es demasiado alto.')
    .optional(),
  notes: z.string().trim().max(300, 'Las notas son demasiado largas.').optional().nullable(),
})

const TableSessionAddItemSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  color: z.string().trim().max(80).optional().nullable(),
  size: z.string().trim().max(80).optional().nullable(),
  quantity: z.coerce
    .number()
    .int('La cantidad debe ser un número entero.')
    .min(1, 'La cantidad mínima es 1.')
    .max(999, 'La cantidad es demasiado alta.'),
  notes: z.string().trim().max(200, 'La nota del platillo es demasiado larga.').optional().nullable(),
})

const AddItemsToTableSessionSchema = z.object({
  sessionId: z.string().min(1, 'Cuenta de mesa inválida.'),
  items: z
    .array(TableSessionAddItemSchema)
    .min(1, 'Agrega al menos un producto.')
    .max(100, 'Demasiados artículos en una sola ronda.'),
})

const MarkTableRoundServedSchema = z.object({
  sessionId: z.string().min(1, 'Cuenta de mesa inválida.'),
  roundNumber: z.coerce
    .number()
    .int('La ronda debe ser un número entero.')
    .min(1, 'Ronda inválida.'),
})

const CancelTableItemSchema = z.object({
  itemId: z.string().min(1, 'Partida inválida.'),
  reason: z
    .string()
    .trim()
    .max(200, 'El motivo es demasiado largo.')
    .optional()
    .nullable(),
})

const sessionItemsOrderBy = [
  { roundNumber: 'asc' as const },
  { createdAt: 'asc' as const },
]

async function getStructuralStoreId() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }
  assertStorePermission(user.storeRole, 'manage_settings')
  return user.store.id
}

async function getTableOperationalContext() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }
  assertStorePermission(user.storeRole, 'operate_pos')

  if (!user.store.hasTables) {
    throw new Error('El servicio en mesas no está activado para esta tienda.')
  }

  const { store } = await assertStoreOperational(user.store.id)
  const openedByName =
    user.name?.trim() || user.email?.trim() || 'Equipo'

  return { store, openedByName }
}

async function getOpenSessionForTable(storeId: string, tableId: string) {
  const session = await prisma.tableSession.findFirst({
    where: {
      storeId,
      tableId,
      status: { in: ['OPEN', 'BILL_REQUESTED'] },
    },
    select: { id: true },
    take: 1,
  })
  return Boolean(session)
}

export async function createStoreTableAction(
  input: CreateStoreTableInput
): Promise<TableMutationResult> {
  try {
    const storeId = await getStructuralStoreId()
    const parsed = CreateStoreTableSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const { name, capacity } = parsed.data

    const duplicate = await prisma.storeTable.findFirst({
      where: {
        storeId,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    })
    if (duplicate) {
      return { error: `Ya existe una mesa llamada "${name}".` }
    }

    const lastTable = await prisma.storeTable.findFirst({
      where: { storeId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    })

    const created = await prisma.storeTable.create({
      data: {
        storeId,
        name,
        capacity,
        status: 'AVAILABLE',
        sortOrder: (lastTable?.sortOrder ?? 0) + 1,
      },
      select: {
        id: true,
        name: true,
        capacity: true,
        status: true,
        sortOrder: true,
      },
    })

    revalidatePath('/configuracion')
    revalidatePath('/mesas')

    return {
      success: true,
      table: { ...created, hasOpenSession: false },
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo crear la mesa.',
    }
  }
}

export async function bulkCreateStoreTablesAction(
  count: number
): Promise<BulkCreateTablesResult> {
  try {
    const storeId = await getStructuralStoreId()
    const parsed = BulkCreateStoreTablesSchema.safeParse(count)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.storeTable.findMany({
        where: { storeId },
        select: { name: true, sortOrder: true },
      })

      const maxSortOrder = existing.reduce(
        (max, table) => Math.max(max, table.sortOrder),
        0
      )
      const names = generateNextTableNames(
        existing.map((table) => table.name),
        parsed.data
      )

      const createdTables: StoreTableSetupItem[] = []
      for (let index = 0; index < names.length; index += 1) {
        const table = await tx.storeTable.create({
          data: {
            storeId,
            name: names[index],
            capacity: 4,
            status: 'AVAILABLE',
            sortOrder: maxSortOrder + index + 1,
          },
          select: {
            id: true,
            name: true,
            capacity: true,
            status: true,
            sortOrder: true,
          },
        })
        createdTables.push({ ...table, hasOpenSession: false })
      }

      return createdTables
    })

    revalidatePath('/configuracion')
    revalidatePath('/mesas')

    return { success: true, tables: created }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudieron generar las mesas.',
    }
  }
}

export async function updateStoreTableAction(
  tableId: string,
  input: UpdateStoreTableInput
): Promise<TableMutationResult> {
  try {
    const storeId = await getStructuralStoreId()

    if (!tableId || typeof tableId !== 'string') {
      return { error: 'Mesa inválida.' }
    }

    const parsed = UpdateStoreTableSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const { name, capacity, status } = parsed.data

    const table = await prisma.storeTable.findFirst({
      where: { id: tableId, storeId },
      select: {
        id: true,
        status: true,
        sortOrder: true,
        sessions: {
          where: { status: { in: ['OPEN', 'BILL_REQUESTED'] } },
          select: { id: true },
          take: 1,
        },
      },
    })
    if (!table) {
      return { error: 'Mesa no encontrada.' }
    }

    const hasOpenSession = table.sessions.length > 0

    if (
      status === 'INACTIVE' &&
      (table.status === 'OCCUPIED' ||
        table.status === 'BILL_REQUESTED' ||
        hasOpenSession)
    ) {
      return {
        error:
          'No puedes pausar una mesa ocupada o con cuenta pedida. Primero cierra la cuenta.',
      }
    }

    if (hasOpenSession && status === 'AVAILABLE') {
      return {
        error:
          'No puedes liberar una mesa con una cuenta abierta.',
      }
    }

    const duplicate = await prisma.storeTable.findFirst({
      where: {
        storeId,
        id: { not: table.id },
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    })
    if (duplicate) {
      return { error: `Ya existe una mesa llamada "${name}".` }
    }

    const updated = await prisma.storeTable.update({
      where: { id: table.id },
      data: { name, capacity, status },
      select: {
        id: true,
        name: true,
        capacity: true,
        status: true,
        sortOrder: true,
      },
    })

    revalidatePath('/configuracion')
    revalidatePath('/mesas')

    return {
      success: true,
      table: { ...updated, hasOpenSession },
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la mesa.',
    }
  }
}

export async function deleteStoreTableAction(
  tableId: string
): Promise<DeleteTableResult> {
  try {
    const storeId = await getStructuralStoreId()

    if (!tableId || typeof tableId !== 'string') {
      return { error: 'Mesa inválida.' }
    }

    const table = await prisma.storeTable.findFirst({
      where: { id: tableId, storeId },
      select: { id: true },
    })
    if (!table) {
      return { error: 'Mesa no encontrada.' }
    }

    const hasOpenSession = await getOpenSessionForTable(storeId, table.id)
    if (hasOpenSession) {
      return {
        error: 'No puedes eliminar una mesa con sesiones abiertas.',
      }
    }

    await prisma.storeTable.delete({ where: { id: table.id } })

    revalidatePath('/configuracion')
    revalidatePath('/mesas')

    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la mesa.',
    }
  }
}

export async function openTableSessionAction(
  input: OpenTableSessionInput
): Promise<OpenTableSessionResult> {
  try {
    const { store, openedByName } = await getTableOperationalContext()
    const parsed = OpenTableSessionSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const { tableId, guestName, notes } = parsed.data
    const guestsCount = parsed.data.guestsCount ?? 1

    const session = await prisma.$transaction(async (tx) => {
      const table = await tx.storeTable.findFirst({
        where: { id: tableId, storeId: store.id },
        select: { id: true, status: true },
      })

      if (!table) {
        throw new Error('Mesa no encontrada.')
      }
      if (table.status === 'INACTIVE') {
        throw new Error('Esta mesa está en pausa. Actívala desde Ajustes.')
      }
      if (table.status !== 'AVAILABLE') {
        throw new Error('Esta mesa ya está ocupada.')
      }

      const activeSession = await tx.tableSession.findFirst({
        where: {
          storeId: store.id,
          tableId: table.id,
          status: { in: ['OPEN', 'BILL_REQUESTED'] },
        },
        select: { id: true },
      })
      if (activeSession) {
        throw new Error('Esta mesa ya tiene una cuenta abierta.')
      }

      const created = await tx.tableSession.create({
        data: {
          storeId: store.id,
          tableId: table.id,
          guestName: guestName?.trim() || null,
          guestsCount,
          status: 'OPEN',
          notes: notes?.trim() || null,
          openedByName,
        },
        include: {
          items: true,
        },
      })

      await tx.storeTable.update({
        where: { id: table.id },
        data: { status: 'OCCUPIED' },
      })

      return created
    })

    revalidatePath('/mesas')
    revalidatePath('/configuracion')

    return {
      success: true,
      session: serializeSession(session),
      tableStatus: 'OCCUPIED',
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo abrir la mesa.',
    }
  }
}

export async function addItemsToTableSessionAction(
  input: AddItemsToTableSessionInput
): Promise<AddTableItemsResult> {
  try {
    const { store } = await getTableOperationalContext()
    const parsed = AddItemsToTableSessionSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findFirst({
        where: { id: parsed.data.sessionId, storeId: store.id },
        select: {
          id: true,
          tableId: true,
          status: true,
        },
      })

      if (!session) {
        throw new Error('Cuenta de mesa no encontrada.')
      }
      if (session.status !== 'OPEN' && session.status !== 'BILL_REQUESTED') {
        throw new Error('Esta cuenta de mesa ya está cerrada.')
      }

      const prepared = await prepareTableSessionItemsInTx(
        tx,
        store.id,
        store.trackStock,
        parsed.data.items
      )

      const lastItem = await tx.tableSessionItem.findFirst({
        where: { sessionId: session.id },
        orderBy: { roundNumber: 'desc' },
        select: { roundNumber: true },
      })
      const roundNumber = (lastItem?.roundNumber ?? 0) + 1

      await tx.tableSessionItem.createMany({
        data: prepared.items.map((item) => ({
          sessionId: session.id,
          productId: item.productId,
          variantId: item.variantId,
          productName: item.productName,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          roundNumber,
          notes: item.notes,
          status: 'PENDING_KITCHEN',
        })),
      })

      const updated = await tx.tableSession.findUniqueOrThrow({
        where: { id: session.id },
        include: {
          items: {
            orderBy: sessionItemsOrderBy,
          },
        },
      })

      return {
        session: updated,
        tableId: session.tableId,
        roundNumber,
        deductedItems: prepared.deductedItems,
      }
    })

    revalidatePath('/mesas')
    revalidatePath('/inventario')
    revalidatePath('/configuracion')
    revalidatePath(`/${store.slug}`)

    if (result.deductedItems.length > 0) {
      after(async () => {
        try {
          await notifyLowStockIfNeeded(store.id, result.deductedItems)
        } catch {
          // Las notificaciones son best-effort y nunca bloquean la comanda.
        }
      })
    }

    return {
      success: true,
      session: serializeSession(result.session),
      tableId: result.tableId,
      roundNumber: result.roundNumber,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo agregar el consumo a la cuenta.',
    }
  }
}

export async function markTableRoundServedAction(
  input: MarkTableRoundServedInput
): Promise<MarkTableRoundServedResult> {
  try {
    const { store } = await getTableOperationalContext()
    const parsed = MarkTableRoundServedSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const servedCount = await prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findFirst({
        where: { id: parsed.data.sessionId, storeId: store.id },
        select: { id: true, status: true },
      })
      if (!session) {
        throw new Error('Cuenta de mesa no encontrada.')
      }
      if (session.status !== 'OPEN' && session.status !== 'BILL_REQUESTED') {
        throw new Error('La cuenta de mesa ya está cerrada.')
      }

      const updated = await tx.tableSessionItem.updateMany({
        where: {
          sessionId: session.id,
          roundNumber: parsed.data.roundNumber,
          status: 'PENDING_KITCHEN',
        },
        data: { status: 'SERVED' },
      })

      if (updated.count === 0) {
        throw new Error('La ronda ya no tiene partidas pendientes.')
      }

      return updated.count
    })

    revalidatePath('/pedidos')
    revalidatePath('/mesas')

    return {
      success: true,
      sessionId: parsed.data.sessionId,
      roundNumber: parsed.data.roundNumber,
      servedCount,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo marcar la ronda como servida.',
    }
  }
}

export async function requestTableBillAction(
  sessionId: string
): Promise<RequestTableBillResult> {
  try {
    const { store } = await getTableOperationalContext()
    const parsedSessionId = z
      .string()
      .min(1, 'Cuenta de mesa inválida.')
      .safeParse(sessionId)
    if (!parsedSessionId.success) {
      return { error: parsedSessionId.error.issues[0].message }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const session = await tx.tableSession.findFirst({
        where: { id: parsedSessionId.data, storeId: store.id },
        select: { id: true, tableId: true, status: true },
      })
      if (!session) {
        throw new Error('Cuenta de mesa no encontrada.')
      }
      if (session.status === 'CLOSED') {
        throw new Error('La cuenta de mesa ya está cerrada.')
      }

      await tx.tableSession.update({
        where: { id: session.id },
        data: { status: 'BILL_REQUESTED' },
      })

      await tx.storeTable.update({
        where: { id: session.tableId },
        data: { status: 'BILL_REQUESTED' },
      })

      return tx.tableSession.findUniqueOrThrow({
        where: { id: session.id },
        include: {
          items: {
            orderBy: sessionItemsOrderBy,
          },
        },
      })
    })

    revalidatePath('/mesas')
    revalidatePath('/pedidos')
    revalidatePath('/configuracion')

    return {
      success: true,
      session: serializeSession(updated),
      tableStatus: 'BILL_REQUESTED',
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo solicitar la pre-cuenta.',
    }
  }
}

export async function cancelTableItemAction(
  input: CancelTableItemInput
): Promise<CancelTableItemResult> {
  try {
    const storeId = await getStructuralStoreId()
    const parsed = CancelTableItemSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const reason = parsed.data.reason?.trim() || null

    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.tableSessionItem.findFirst({
        where: {
          id: parsed.data.itemId,
          session: { storeId },
        },
        select: {
          id: true,
          productId: true,
          variantId: true,
          variantLabel: true,
          quantity: true,
          status: true,
          notes: true,
          session: {
            select: {
              id: true,
              tableId: true,
              status: true,
            },
          },
        },
      })

      if (!item) {
        throw new Error('Partida no encontrada.')
      }
      if (
        item.session.status !== 'OPEN' &&
        item.session.status !== 'BILL_REQUESTED'
      ) {
        throw new Error(
          'Solo se pueden cancelar partidas de cuentas abiertas.'
        )
      }
      if (item.status === 'CANCELLED') {
        throw new Error('La partida ya fue cancelada.')
      }

      const storeConfig = await tx.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { trackStock: true, slug: true },
      })

      await tx.tableSessionItem.update({
        where: { id: item.id },
        data: {
          status: 'CANCELLED',
          ...(reason ? { notes: reason } : {}),
        },
      })

      await restoreCancelledTableItemStockInTx(
        tx,
        storeId,
        storeConfig.trackStock,
        {
          productId: item.productId,
          variantId: item.variantId,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
        }
      )

      const updatedSession = await tx.tableSession.findUniqueOrThrow({
        where: { id: item.session.id },
        include: {
          items: {
            orderBy: sessionItemsOrderBy,
          },
        },
      })

      return {
        session: updatedSession,
        tableId: item.session.tableId,
        slug: storeConfig.slug,
      }
    })

    revalidatePath('/mesas')
    revalidatePath('/pedidos')
    revalidatePath('/inventario')
    revalidatePath('/configuracion')
    revalidatePath(`/${result.slug}`)

    return {
      success: true,
      session: serializeSession(result.session),
      tableId: result.tableId,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo cancelar la partida.',
    }
  }
}
