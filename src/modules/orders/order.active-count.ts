import type { Prisma } from '@/src/generated/prisma'
import { prisma } from '@/src/lib/prisma'

export interface ActiveOrdersCount {
  pendingCount: number
  preparingCount: number
  latestOrderId: string | null
}

/**
 * Conteo ligero de pedidos activos (pendientes / por preparar) para el
 * polling global del dashboard. Excluye pedidos con insumos internos.
 */
export async function getActiveOrdersCount(
  storeId: string
): Promise<ActiveOrdersCount> {
  const where: Prisma.OrderWhereInput = {
    storeId,
    status: { in: ['PENDING', 'PREPARING'] },
    items: {
      none: {
        product: { is: { isInternalSupply: true } },
      },
    },
  }

  const [groups, latestOrder] = await Promise.all([
    prisma.order.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    }),
    prisma.order.findFirst({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    }),
  ])

  let pendingCount = 0
  let preparingCount = 0

  for (const group of groups) {
    if (group.status === 'PENDING') pendingCount = group._count._all
    if (group.status === 'PREPARING') preparingCount = group._count._all
  }

  return {
    pendingCount,
    preparingCount,
    latestOrderId: latestOrder?.id ?? null,
  }
}
