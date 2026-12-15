import { NextResponse } from 'next/server'

import { getCurrentUser } from '@/src/lib/auth'
import { getMexicoDateKey } from '@/src/lib/date-mx'
import { prisma } from '@/src/lib/prisma'

/**
 * Endpoint ligero de sincronización para /pedidos y /ventas.
 *
 * No devuelve pedidos completos: solo una huella barata de cambios (número de
 * pedidos + fechas extremas + día operativo) para que el dashboard decida si
 * vale la pena pedir un `router.refresh()` o si no hubo cambios en Neon.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user?.store) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  const storeId = user.store.id

  try {
    // Una sola consulta agrupada por estado trae los conteos y las fechas
    // extremas; evita 3 viajes por sonda a Neon. En paralelo se consulta la
    // huella de rondas de mesa pendientes para refrescar /pedidos y /mesas.
    const [groups, pendingTableItems] = await Promise.all([
      prisma.order.groupBy({
        by: ['status'],
        where: { storeId },
        _count: { _all: true },
        _max: { updatedAt: true, createdAt: true },
      }),
      prisma.tableSessionItem.aggregate({
        where: {
          status: 'PENDING_KITCHEN',
          session: {
            storeId,
            status: { in: ['OPEN', 'BILL_REQUESTED'] },
          },
        },
        _count: { _all: true },
        _max: { createdAt: true },
      }),
    ])

    let totalOrders = 0
    let pendingCount = 0
    let preparingCount = 0
    let lastCreatedAt = 0
    let lastUpdatedAt = 0

    for (const group of groups) {
      const count = group._count._all
      totalOrders += count

      if (group.status === 'PENDING') pendingCount = count
      if (group.status === 'PREPARING') preparingCount = count

      const createdAt = group._max.createdAt?.getTime() ?? 0
      const updatedAt = group._max.updatedAt?.getTime() ?? 0
      if (createdAt > lastCreatedAt) lastCreatedAt = createdAt
      if (updatedAt > lastUpdatedAt) lastUpdatedAt = updatedAt
    }

    const pendingTableItemsCount = pendingTableItems._count._all
    const lastTableItemAt =
      pendingTableItems._max.createdAt?.getTime() ?? 0

    // Al cambiar el día operativo (medianoche en America/Mexico_City) la huella
    // cambia aunque no haya pedidos nuevos, para que /pedidos refresque su
    // vista "de hoy" sin esperar a una venta.
    const dayKey = getMexicoDateKey()

    return NextResponse.json(
      {
        fingerprint: `${dayKey}:${totalOrders}:${lastCreatedAt}:${lastUpdatedAt}:${pendingTableItemsCount}:${lastTableItemAt}`,
        pendingCount,
        preparingCount,
        pendingTableItemsCount,
        actionableCount:
          pendingCount + preparingCount + pendingTableItemsCount,
      },
      {
        // Nunca cachear: es una sonda de cambios en tiempo real.
        headers: { 'Cache-Control': 'no-store' },
      }
    )
  } catch {
    return NextResponse.json(
      { error: 'No se pudo consultar el estado de los pedidos.' },
      { status: 500 }
    )
  }
}
