import { prisma } from '@/src/lib/prisma'
import { ColorVariant } from '@/src/types/catalog'
import { getTotalProductStock } from '@/src/modules/inventory/stock.service'

export interface StoreSalesSnapshot {
  storeName: string
  currency: 'MXN'
  generatedAt: string
  trackStock: boolean
  pendingOrders: {
    count: number
    estimatedAmount: number
  }
  preparingOrders: {
    count: number
    estimatedAmount: number
  }
  completedLast30Days: {
    totalOrders: number
    totalRevenue: number
    averageTicket: number
    dailyBreakdown: {
      date: string // YYYY-MM-DD
      ordersCount: number
      revenue: number
    }[]
    topProducts: {
      productName: string
      unitsSold: number
      revenue: number
    }[]
  }
  lowStockProducts: {
    name: string
    remainingUnits: number
  }[]
}

export async function getStoreSalesSnapshot(
  storeId: string
): Promise<StoreSalesSnapshot> {
  const store = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { name: true, trackStock: true },
  })

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  const [openOrders, completedOrders, activeProducts] = await Promise.all([
    prisma.order.findMany({
      where: { storeId, status: { in: ['PENDING', 'PREPARING'] } },
      select: { totalAmount: true, status: true },
    }),
    prisma.order.findMany({
      where: {
        storeId,
        status: 'COMPLETED',
        confirmedAt: { gte: thirtyDaysAgo },
      },
      orderBy: { confirmedAt: 'desc' },
      include: {
        items: {
          select: {
            productName: true,
            quantity: true,
            unitPrice: true,
          },
        },
      },
    }),
    store.trackStock
      ? prisma.product.findMany({
          where: { storeId, isActive: true },
          select: { name: true, variants: true },
        })
      : Promise.resolve([]),
  ])

  // 1. Pedidos abiertos: por confirmar (retail) y por preparar (alimentos).
  //    Ninguno se contabiliza como ingreso hasta pasar a COMPLETED.
  const pendingOrders = openOrders.filter((o) => o.status === 'PENDING')
  const preparingOrders = openOrders.filter((o) => o.status === 'PREPARING')
  const pendingEstimated = pendingOrders.reduce(
    (acc, o) => acc + Number(o.totalAmount),
    0
  )
  const preparingEstimated = preparingOrders.reduce(
    (acc, o) => acc + Number(o.totalAmount),
    0
  )

  // 2. Ventas cerradas (últimos 30 días) + desglose diario + top productos
  let totalRevenue = 0
  const byDay = new Map<string, { ordersCount: number; revenue: number }>()
  const byProduct = new Map<string, { unitsSold: number; revenue: number }>()

  for (const order of completedOrders) {
    const amount = Number(order.totalAmount)
    totalRevenue += amount

    const dateKey = (order.confirmedAt ?? order.createdAt)
      .toISOString()
      .slice(0, 10)
    const dayEntry = byDay.get(dateKey) ?? { ordersCount: 0, revenue: 0 }
    dayEntry.ordersCount += 1
    dayEntry.revenue += amount
    byDay.set(dateKey, dayEntry)

    for (const item of order.items) {
      const prodEntry = byProduct.get(item.productName) ?? {
        unitsSold: 0,
        revenue: 0,
      }
      prodEntry.unitsSold += item.quantity
      prodEntry.revenue += Number(item.unitPrice) * item.quantity
      byProduct.set(item.productName, prodEntry)
    }
  }

  const dailyBreakdown = Array.from(byDay.entries())
    .map(([date, stats]) => ({ date, ...stats }))
    .sort((a, b) => b.date.localeCompare(a.date))

  const topProducts = Array.from(byProduct.entries())
    .map(([productName, stats]) => ({ productName, ...stats }))
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 5)

  // 3. Productos con stock bajo (<= 3 unidades) si trackStock está activo
  const lowStockProducts = activeProducts
    .map((p) => {
      const variants = (Array.isArray(p.variants) ? p.variants : []) as ColorVariant[]
      return {
        name: p.name,
        remainingUnits: getTotalProductStock(variants),
      }
    })
    .filter((p) => p.remainingUnits <= 3)
    .sort((a, b) => a.remainingUnits - b.remainingUnits)
    .slice(0, 8)

  return {
    storeName: store.name,
    currency: 'MXN',
    generatedAt: new Date().toISOString(),
    trackStock: store.trackStock,
    pendingOrders: {
      count: pendingOrders.length,
      estimatedAmount: pendingEstimated,
    },
    preparingOrders: {
      count: preparingOrders.length,
      estimatedAmount: preparingEstimated,
    },
    completedLast30Days: {
      totalOrders: completedOrders.length,
      totalRevenue,
      averageTicket:
        completedOrders.length > 0
          ? Math.round(totalRevenue / completedOrders.length)
          : 0,
      dailyBreakdown,
      topProducts,
    },
    lowStockProducts,
  }
}