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
    const [aggregate, pendingCount, preparingCount] = await Promise.all([
      prisma.order.aggregate({
        where: { storeId },
        _count: { _all: true },
        _max: { updatedAt: true, createdAt: true },
      }),
      prisma.order.count({
        where: { storeId, status: 'PENDING' },
      }),
      prisma.order.count({
        where: { storeId, status: 'PREPARING' },
      }),
    ])

    const totalOrders = aggregate._count._all
    const lastCreatedAt = aggregate._max.createdAt?.getTime() ?? 0
    const lastUpdatedAt = aggregate._max.updatedAt?.getTime() ?? 0
    // Al cambiar el día operativo (medianoche en America/Mexico_City) la huella
    // cambia aunque no haya pedidos nuevos, para que /pedidos refresque su
    // vista "de hoy" sin esperar a una venta.
    const dayKey = getMexicoDateKey()

    return NextResponse.json(
      {
        fingerprint: `${dayKey}:${totalOrders}:${lastCreatedAt}:${lastUpdatedAt}`,
        pendingCount,
        preparingCount,
        actionableCount: pendingCount + preparingCount,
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
