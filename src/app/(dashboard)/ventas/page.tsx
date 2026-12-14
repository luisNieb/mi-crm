import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { OrdersDashboard } from '@/src/modules/orders/conponents/OrdersDashboard'
import { ColorVariant } from '@/src/types/catalog'
import { redirect } from 'next/navigation'
import { VentasHeader } from './VentasHeader'

export default async function VentasPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }


  const [store, orders, products, preparingSummary] = await Promise.all([
    prisma.store.findUniqueOrThrow({
    where: { id: user.store.id },
    select: {
      name: true,
      businessType: true,
      whatsappNumber: true,
      primaryColor: true,
      option1Label: true,
      option2Label: true,
      retailPriceLabel: true,
      wholesalePriceLabel: true,
    },
  }),
    prisma.order.findMany({
      where: {
        storeId: user.store.id,
        status: { in: ['PENDING', 'PREPARING', 'COMPLETED'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        items: true,
        customer: { select: { totalOrders: true, totalSpent: true } },
      },
    }),
    prisma.product.findMany({
      where: { storeId: user.store.id, isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        retailPrice: true,
        wholesalePrice: true,
        variants: true,
      },
    }),
    // Indicador exacto, independiente del límite de 100 órdenes del historial.
    prisma.order.aggregate({
      where: { storeId: user.store.id, status: 'PREPARING' },
      _count: { _all: true },
      _sum: { totalAmount: true },
    }),
  ])

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  let todayTotal = 0
  let last7DaysTotal = 0
  let monthTotal = 0

  for (const o of orders) {
    // Solo las ventas realizadas cuentan como ingreso.
    if (o.status !== 'COMPLETED' || !o.confirmedAt) continue
    const amount = Number(o.totalAmount)
    if (o.confirmedAt >= startOfToday) todayTotal += amount
    if (o.confirmedAt >= sevenDaysAgo) last7DaysTotal += amount
    if (o.confirmedAt >= startOfMonth) monthTotal += amount
  }

  const preparingCount = preparingSummary._count._all
  const preparingAmount = Number(preparingSummary._sum.totalAmount ?? 0)

  const serializedOrders = orders.map((o) => ({
    id: o.id,
    folio: o.folio,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    status: o.status,
    source: o.source,
    isWholesale: o.isWholesale,
    totalAmount: Number(o.totalAmount),
    notes: o.notes,
    createdAt: o.createdAt.toISOString(),
    confirmedAt: o.confirmedAt ? o.confirmedAt.toISOString() : null,
    customerStats: o.customer
      ? {
          totalOrders: o.customer.totalOrders,
          totalSpent: Number(o.customer.totalSpent),
        }
      : null,
    items: o.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      color: i.color,
      size: i.size,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
    })),
  }))

  const catalogProducts = products.map((p) => ({
    id: p.id,
    name: p.name,
    retailPrice: Number(p.retailPrice),
    wholesalePrice: Number(p.wholesalePrice),
    variants: (Array.isArray(p.variants) ? p.variants : []) as ColorVariant[],
  }))

  return (
    <div className="mx-auto max-w-2xl px-4 pt-5">
      <VentasHeader />

      <OrdersDashboard
        storeInfo={{ ...store, brandColor: store.primaryColor }}
        orders={serializedOrders}
        catalogProducts={catalogProducts}
        kpis={{
          todayTotal,
          last7DaysTotal,
          monthTotal,
          preparingCount,
          preparingAmount,
        }}
      />
    </div>
  )
}