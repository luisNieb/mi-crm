import { getCurrentUser } from '@/src/lib/auth'
import {
  getMexicoDateKey,
  getMexicoDayBounds,
  getMexicoDayStart,
  getMexicoMonthStart,
  parseMexicoDateKey,
} from '@/src/lib/date-mx'
import { prisma } from '@/src/lib/prisma'
import { OrdersDashboard } from '@/src/modules/orders/conponents/OrdersDashboard'
import {
  canExportSales,
  guardStorePage,
} from '@/src/modules/auth/store-permissions'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import { ColorVariant } from '@/src/types/catalog'
import { redirect } from 'next/navigation'

interface VentasPageProps {
  // En Next.js 15+ `searchParams` llega como Promise.
  searchParams: Promise<{ fecha?: string | string[] }>
}

export default async function VentasPage({ searchParams }: VentasPageProps) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'sales')

  const params = await searchParams
  const requestedFecha = Array.isArray(params.fecha)
    ? params.fecha[0]
    : params.fecha
  // ?fecha=YYYY-MM-DD resuelto en hora de México; sin fecha o inválida → hoy.
  const selectedDay = parseMexicoDateKey(requestedFecha)

  const now = new Date()
  const today = getMexicoDayBounds(now)
  const todayDateKey = getMexicoDateKey(now)
  const yesterdayDateKey = getMexicoDateKey(getMexicoDayStart(now, -1))
  const sevenDaysStart = getMexicoDayStart(now, -6)
  const monthStart = getMexicoMonthStart(now)

  const orderInclude = {
    items: true,
    customer: { select: { ordersCount: true, totalSpent: true } },
  } as const

  const [store, kpiOrders, activeOrders, daySales, products, preparingSummary] =
    await Promise.all([
      prisma.store.findUniqueOrThrow({
        where: { id: user.store.id },
        select: {
          name: true,
          slug: true,
          businessType: true,
          whatsappNumber: true,
          primaryColor: true,
          option1Label: true,
          option2Label: true,
          retailPriceLabel: true,
          wholesalePriceLabel: true,
        },
      }),
      // Base de las 3 tarjetas (Hoy / 7 días / Este mes): mismo criterio de
      // ventana que antes, solo se seleccionan los campos que usan los KPIs.
      prisma.order.findMany({
        where: {
          storeId: user.store.id,
          status: { in: ['PENDING', 'PREPARING', 'COMPLETED'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          status: true,
          totalAmount: true,
          confirmedAt: true,
          createdAt: true,
        },
      }),
      // Pedidos abiertos: sin filtro de fecha para no ocultar nada pendiente.
      prisma.order.findMany({
        where: {
          storeId: user.store.id,
          status: { in: ['PENDING', 'PREPARING'] },
        },
        orderBy: { createdAt: 'desc' },
        include: orderInclude,
      }),
      // Ventas realizadas del día seleccionado (hoy por defecto).
      prisma.order.findMany({
        where: {
          storeId: user.store.id,
          status: 'COMPLETED',
          OR: [
            {
              confirmedAt: {
                gte: selectedDay.start,
                lte: selectedDay.end,
              },
            },
            {
              confirmedAt: null,
              createdAt: { gte: selectedDay.start, lte: selectedDay.end },
            },
          ],
        },
        orderBy: [
          { confirmedAt: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
        include: orderInclude,
      }),
      prisma.product.findMany({
        where: {
          storeId: user.store.id,
          isActive: true,
          isInternalSupply: false,
        },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          retailPrice: true,
          wholesalePrice: true,
          variants: true,
        },
      }),
      // Indicador exacto, independiente del día seleccionado.
      prisma.order.aggregate({
        where: { storeId: user.store.id, status: 'PREPARING' },
        _count: { _all: true },
        _sum: { totalAmount: true },
      }),
    ])

  // Cortes diarios en hora de México: con la zona del servidor (UTC), el día
  // cortaría a las 18:00 locales y las ventas de la tarde/noche se irían al
  // día siguiente.
  let todayTotal = 0
  let last7DaysTotal = 0
  let monthTotal = 0

  for (const o of kpiOrders) {
    // Solo las ventas realizadas cuentan como ingreso.
    if (o.status !== 'COMPLETED') continue
    const amount = Number(o.totalAmount)
    // Igual que en reportes: la fecha de venta es `confirmedAt` y, si la orden
    // es histórica y no lo tiene, su `createdAt`.
    const soldAt = o.confirmedAt ?? o.createdAt

    if (soldAt >= today.start && soldAt <= today.end) todayTotal += amount
    if (soldAt >= sevenDaysStart) last7DaysTotal += amount
    if (soldAt >= monthStart) monthTotal += amount
  }

  const preparingCount = preparingSummary._count._all
  const preparingAmount = Number(preparingSummary._sum.totalAmount ?? 0)

  const orders = [...activeOrders, ...daySales]

  const serializedOrders = orders.map((o) => ({
    id: o.id,
    folio: o.folio,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    status: o.status,
    source: o.source,
    paymentMethod: o.paymentMethod,
    cashReceived: o.cashReceived != null ? Number(o.cashReceived) : null,
    changeGiven: o.changeGiven != null ? Number(o.changeGiven) : null,
    isWholesale: o.isWholesale,
    totalAmount: Number(o.totalAmount),
    couponCode: o.couponCode,
    discountAmount: o.discountAmount,
    fulfillmentType: o.fulfillmentType,
    deliveryRecipient: o.deliveryRecipient,
    deliveryPhone: o.deliveryPhone,
    deliveryStreet: o.deliveryStreet,
    deliveryCity: o.deliveryCity,
    deliveryReferences: o.deliveryReferences,
    deliveryFee: o.deliveryFee,
    notes: o.notes,
    tableSessionId: o.tableSessionId,
    tableName: o.tableName,
    tipAmount: o.tipAmount,
    createdAt: o.createdAt.toISOString(),
    confirmedAt: o.confirmedAt ? o.confirmedAt.toISOString() : null,
    updatedAt: o.updatedAt.toISOString(),
    customerStats: o.customer
      ? {
          totalOrders: o.customer.ordersCount,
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
      selectedAddons: parseSelectedAddonsSnapshot(i.selectedAddons),
      addonsTotal: Number(i.addonsTotal),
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
    <div className="w-full">
      <OrdersDashboard
        storeInfo={{ ...store, brandColor: store.primaryColor }}
        storeSlug={store.slug}
        canExportSales={canExportSales(user)}
        orders={serializedOrders}
        catalogProducts={catalogProducts}
        dateFilter={{
          selectedDateKey: selectedDay.dateKey,
          todayDateKey,
          yesterdayDateKey,
        }}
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
