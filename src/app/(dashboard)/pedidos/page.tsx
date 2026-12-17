import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { getMexicoDayBounds } from '@/src/lib/date-mx'
import { prisma } from '@/src/lib/prisma'
import { getStoreLabels, resolvePriceLabels } from '@/src/lib/store-labels'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import {
  parseLimitParam,
  parsePageParam,
  type SearchParamValue,
} from '@/src/lib/pagination'
import { hasPermission } from '@/src/lib/permissions'
import { ColorVariant } from '@/src/types/catalog'
import { PedidosOperaciones } from '@/src/modules/orders/conponents/PedidosOperaciones'
import { getPendingTableRounds } from '@/src/modules/tables/table.queries'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'
import type { Prisma } from '@/src/generated/prisma'

// Depende de la sesión y de las comandas en tiempo real.
export const instant = false

const DEFAULT_PAGE_LIMIT = 10
const ALLOWED_PAGE_LIMITS = [5, 10] as const

interface PedidosPageProps {
  searchParams: Promise<{
    page?: SearchParamValue
    limit?: SearchParamValue
  }>
}

export default async function PedidosPage({ searchParams }: PedidosPageProps) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'orders')

  const params = await searchParams
  const page = parsePageParam(params.page)
  const limit = parseLimitParam(
    params.limit,
    ALLOWED_PAGE_LIMITS,
    DEFAULT_PAGE_LIMIT
  )

  // /pedidos es una vista estrictamente operativa del día: "hoy" se calcula en
  // la zona horaria del negocio, no en la del servidor (Vercel corre en UTC).
  const today = getMexicoDayBounds()

  const orderInclude = {
    items: true,
    customer: { select: { ordersCount: true, totalSpent: true } },
  } as const

  const completedWhere: Prisma.OrderWhereInput = {
    storeId: user.store.id,
    status: 'COMPLETED',
    OR: [
      { confirmedAt: { gte: today.start, lte: today.end } },
      {
        confirmedAt: null,
        updatedAt: { gte: today.start, lte: today.end },
      },
    ],
  }
  const completedOrderBy: Prisma.OrderOrderByWithRelationInput[] = [
    { confirmedAt: { sort: 'desc', nulls: 'last' } },
    { updatedAt: 'desc' },
    { id: 'desc' },
  ]
  const skip = (page - 1) * limit

  const [
    store,
    activeOrders,
    todayCompleted,
    completedCount,
    todayCancelled,
    products,
    tableRounds,
  ] = await Promise.all([
      prisma.store.findUniqueOrThrow({
        where: { id: user.store.id },
        select: {
          name: true,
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
      // Las comandas abiertas nunca se ocultan: sin filtro de fecha.
      prisma.order.findMany({
        where: {
          storeId: user.store.id,
          status: { in: ['PENDING', 'PREPARING'] },
        },
        orderBy: { createdAt: 'asc' },
        include: orderInclude,
      }),
      // Ventas realizadas: solo las cerradas hoy, paginadas desde el servidor
      // (las más recientes primero).
      prisma.order.findMany({
        where: completedWhere,
        orderBy: completedOrderBy,
        skip,
        take: limit,
        include: orderInclude,
      }),
      prisma.order.count({ where: completedWhere }),
      // Cancelados: solo los movimientos de hoy, por `updatedAt` (momento en
      // que se canceló la orden). El historial completo vive en /ventas.
      prisma.order.findMany({
        where: {
          storeId: user.store.id,
          status: 'CANCELLED',
          updatedAt: { gte: today.start, lte: today.end },
        },
        orderBy: { updatedAt: 'desc' },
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
      user.store.hasTables
        ? getPendingTableRounds(user.store.id)
        : Promise.resolve([]),
    ])

  const totalPages = Math.max(1, Math.ceil(completedCount / limit))
  const resolvedPage = Math.min(page, totalPages)
  let pagedCompleted = todayCompleted
  if (completedCount > 0 && page > totalPages) {
    pagedCompleted = await prisma.order.findMany({
      where: completedWhere,
      orderBy: completedOrderBy,
      skip: (resolvedPage - 1) * limit,
      take: limit,
      include: orderInclude,
    })
  }

  const orders = [...activeOrders, ...pagedCompleted, ...todayCancelled]

  const serializedOrders = orders.map((order) => ({
    id: order.id,
    folio: order.folio,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    status: order.status,
    source: order.source,
    paymentMethod: order.paymentMethod,
    cashReceived: order.cashReceived != null ? Number(order.cashReceived) : null,
    changeGiven: order.changeGiven != null ? Number(order.changeGiven) : null,
    isWholesale: order.isWholesale,
    totalAmount: Number(order.totalAmount),
    couponCode: order.couponCode,
    discountAmount: order.discountAmount,
    fulfillmentType: order.fulfillmentType,
    deliveryRecipient: order.deliveryRecipient,
    deliveryPhone: order.deliveryPhone,
    deliveryStreet: order.deliveryStreet,
    deliveryCity: order.deliveryCity,
    deliveryReferences: order.deliveryReferences,
    deliveryFee: order.deliveryFee,
    notes: order.notes,
    tableSessionId: order.tableSessionId,
    tableName: order.tableName,
    tipAmount: order.tipAmount,
    createdAt: order.createdAt.toISOString(),
    confirmedAt: order.confirmedAt ? order.confirmedAt.toISOString() : null,
    updatedAt: order.updatedAt.toISOString(),
    customerStats: order.customer
      ? {
          totalOrders: order.customer.ordersCount,
          totalSpent: Number(order.customer.totalSpent),
        }
      : null,
    items: order.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      selectedAddons: parseSelectedAddonsSnapshot(item.selectedAddons),
      addonsTotal: Number(item.addonsTotal),
    })),
  }))

  const catalogProducts = products.map((product) => ({
    id: product.id,
    name: product.name,
    retailPrice: Number(product.retailPrice),
    wholesalePrice: Number(product.wholesalePrice),
    variants: (Array.isArray(product.variants)
      ? product.variants
      : []) as ColorVariant[],
  }))

  const labels = getStoreLabels(store)
  const priceLabels = resolvePriceLabels(store)

  return (
    <div className="mx-auto w-full max-w-7xl pt-1">
      <PedidosOperaciones
        orders={serializedOrders}
        catalogProducts={catalogProducts}
        tableRounds={tableRounds}
        storeInfo={{
          name: store.name,
          businessType: store.businessType,
          whatsappNumber: store.whatsappNumber,
          brandColor: store.primaryColor,
          option1Label: labels.opt1,
          option2Label: labels.opt2,
          retailPriceLabel: priceLabels.retailPriceLabel,
          wholesalePriceLabel: priceLabels.wholesalePriceLabel,
        }}
        ticketSettings={mapStoreToTicketSettings(store)}
        canViewSales={hasPermission(user, 'sales')}
        pagination={{
          page: resolvedPage,
          pageSize: limit,
          totalItems: completedCount,
          totalPages,
        }}
      />
    </div>
  )
}
