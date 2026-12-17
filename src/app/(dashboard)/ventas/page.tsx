import { getCurrentUser } from '@/src/lib/auth'
import {
  getMexicoDateKey,
  getMexicoDayBounds,
  getMexicoDayStart,
  getMexicoMonthStart,
  parseMexicoDateKey,
} from '@/src/lib/date-mx'
import {
  firstSearchParam,
  parseLimitParam,
  parsePageParam,
  type SearchParamValue,
} from '@/src/lib/pagination'
import { prisma } from '@/src/lib/prisma'
import { OrdersDashboard } from '@/src/modules/orders/conponents/OrdersDashboard'
import {
  canExportSales,
  guardStorePage,
} from '@/src/modules/auth/store-permissions'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import { ColorVariant } from '@/src/types/catalog'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'
import type { Prisma } from '@/src/generated/prisma'
import { redirect } from 'next/navigation'

export const instant = false

const DEFAULT_PAGE_LIMIT = 10
const ALLOWED_PAGE_LIMITS = [5, 10] as const
const PAYMENT_METHODS: readonly PaymentMethod[] = ['CASH', 'TRANSFER', 'CARD']

interface VentasPageProps {
  // En Next.js 15+ `searchParams` llega como Promise.
  searchParams: Promise<{
    fecha?: SearchParamValue
    page?: SearchParamValue
    limit?: SearchParamValue
    q?: SearchParamValue
    metodo?: SearchParamValue
  }>
}

function parsePaymentMethod(value: SearchParamValue): PaymentMethod | null {
  const raw = firstSearchParam(value)?.toUpperCase()
  return PAYMENT_METHODS.find((method) => method === raw) ?? null
}

export default async function VentasPage({ searchParams }: VentasPageProps) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'sales')

  const params = await searchParams
  const storeId = user.store.id
  const requestedFecha = firstSearchParam(params.fecha)
  // ?fecha=YYYY-MM-DD resuelto en hora de México; sin fecha o inválida → hoy.
  const selectedDay = parseMexicoDateKey(requestedFecha)
  const page = parsePageParam(params.page)
  const limit = parseLimitParam(
    params.limit,
    ALLOWED_PAGE_LIMITS,
    DEFAULT_PAGE_LIMIT
  )
  const searchQuery = firstSearchParam(params.q)?.trim() ?? ''
  const paymentFilter = parsePaymentMethod(params.metodo)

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

  const orderBy: Prisma.OrderOrderByWithRelationInput[] = [
    { confirmedAt: { sort: 'desc', nulls: 'last' } },
    { createdAt: 'desc' },
    { id: 'desc' },
  ]

  const selectedDayWhere: Prisma.OrderWhereInput = {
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
  }

  const filterConditions: Prisma.OrderWhereInput[] = [selectedDayWhere]
  if (searchQuery) {
    const searchConditions: Prisma.OrderWhereInput[] = [
      { customerName: { contains: searchQuery, mode: 'insensitive' } },
      { customerPhone: { contains: searchQuery, mode: 'insensitive' } },
      {
        items: {
          some: { productName: { contains: searchQuery, mode: 'insensitive' } },
        },
      },
    ]
    if (/^\d+$/.test(searchQuery)) {
      searchConditions.push({ folio: Number(searchQuery) })
    }
    filterConditions.push({ OR: searchConditions })
  }
  if (paymentFilter) {
    filterConditions.push({ paymentMethod: paymentFilter })
  }

  // Ventas realizadas del día seleccionado + filtros de historial.
  const historyWhere: Prisma.OrderWhereInput = {
    storeId,
    status: 'COMPLETED',
    AND: filterConditions,
  }

  const todayWhere: Prisma.OrderWhereInput = {
    storeId,
    status: 'COMPLETED',
    OR: [
      { confirmedAt: { gte: today.start, lte: today.end } },
      {
        confirmedAt: null,
        createdAt: { gte: today.start, lte: today.end },
      },
    ],
  }

  const last7DaysWhere: Prisma.OrderWhereInput = {
    storeId,
    status: 'COMPLETED',
    OR: [
      { confirmedAt: { gte: sevenDaysStart } },
      { confirmedAt: null, createdAt: { gte: sevenDaysStart } },
    ],
  }

  const monthWhere: Prisma.OrderWhereInput = {
    storeId,
    status: 'COMPLETED',
    OR: [
      { confirmedAt: { gte: monthStart } },
      { confirmedAt: null, createdAt: { gte: monthStart } },
    ],
  }

  const skip = (page - 1) * limit

  const [
    store,
    activeOrders,
    historyOrders,
    historyCount,
    historySummary,
    todaySummary,
    last7DaysSummary,
    monthSummary,
    products,
    preparingSummary,
  ] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        name: true,
        slug: true,
        businessType: true,
        whatsappNumber: true,
        primaryColor: true,
        logoUrl: true,
        address: true,
        option1Label: true,
        option2Label: true,
        retailPriceLabel: true,
        wholesalePriceLabel: true,
        ticketPaperWidth: true,
        ticketFooterMessage: true,
        showLogoOnTicket: true,
      },
    }),
    // Pedidos abiertos: sin filtro de fecha para no ocultar nada pendiente.
    prisma.order.findMany({
      where: {
        storeId,
        status: { in: ['PENDING', 'PREPARING'] },
      },
      orderBy: { createdAt: 'desc' },
      include: orderInclude,
    }),
    // Historial paginado: solo la página vigente, nunca todo el histórico.
    prisma.order.findMany({
      where: historyWhere,
      skip,
      take: limit,
      orderBy,
      include: orderInclude,
    }),
    prisma.order.count({ where: historyWhere }),
    prisma.order.aggregate({
      where: historyWhere,
      _sum: { totalAmount: true },
    }),
    // KPIs exactos con aggregate, independientes de la página visible.
    prisma.order.aggregate({
      where: todayWhere,
      _sum: { totalAmount: true },
    }),
    prisma.order.aggregate({
      where: last7DaysWhere,
      _sum: { totalAmount: true },
    }),
    prisma.order.aggregate({
      where: monthWhere,
      _sum: { totalAmount: true },
    }),
    prisma.product.findMany({
      where: {
        storeId,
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
      where: { storeId, status: 'PREPARING' },
      _count: { _all: true },
      _sum: { totalAmount: true },
    }),
  ])

  const totalPages = Math.max(1, Math.ceil(historyCount / limit))
  const resolvedPage = Math.min(page, totalPages)
  let pagedHistoryOrders = historyOrders
  if (historyCount > 0 && page > totalPages) {
    pagedHistoryOrders = await prisma.order.findMany({
      where: historyWhere,
      skip: (resolvedPage - 1) * limit,
      take: limit,
      orderBy,
      include: orderInclude,
    })
  }

  const todayTotal = Number(todaySummary._sum.totalAmount ?? 0)
  const last7DaysTotal = Number(last7DaysSummary._sum.totalAmount ?? 0)
  const monthTotal = Number(monthSummary._sum.totalAmount ?? 0)
  const selectedDayTotal = Number(historySummary._sum.totalAmount ?? 0)
  const preparingCount = preparingSummary._count._all
  const preparingAmount = Number(preparingSummary._sum.totalAmount ?? 0)

  const orders = [...activeOrders, ...pagedHistoryOrders]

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
        ticketSettings={mapStoreToTicketSettings(store)}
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
        pagination={{
          page: resolvedPage,
          pageSize: limit,
          totalItems: historyCount,
          totalPages,
        }}
        filters={{
          q: searchQuery,
          paymentMethod: paymentFilter ?? '',
        }}
        selectedDayTotal={selectedDayTotal}
      />
    </div>
  )
}
