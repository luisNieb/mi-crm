import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { getMexicoDayBounds } from '@/src/lib/date-mx'
import { prisma } from '@/src/lib/prisma'
import { getStoreLabels, resolvePriceLabels } from '@/src/lib/store-labels'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import { ColorVariant } from '@/src/types/catalog'
import { PedidosOperaciones } from '@/src/modules/orders/conponents/PedidosOperaciones'
import { getPendingTableRounds } from '@/src/modules/tables/table.queries'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'

// Depende de la sesión y de las comandas en tiempo real.
export const instant = false

export default async function PedidosPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'orders')

  // /pedidos es una vista estrictamente operativa del día: "hoy" se calcula en
  // la zona horaria del negocio, no en la del servidor (Vercel corre en UTC).
  const today = getMexicoDayBounds()

  const orderInclude = {
    items: true,
    customer: { select: { ordersCount: true, totalSpent: true } },
  } as const

  const [
    store,
    activeOrders,
    todayCompleted,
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
      // Ventas realizadas: solo las cerradas hoy, de la más reciente a la más
      // antigua (`confirmedAt`; `updatedAt` cuando no hubo confirmación).
      prisma.order.findMany({
        where: {
          storeId: user.store.id,
          status: 'COMPLETED',
          OR: [
            { confirmedAt: { gte: today.start, lte: today.end } },
            {
              confirmedAt: null,
              updatedAt: { gte: today.start, lte: today.end },
            },
          ],
        },
        orderBy: [
          { confirmedAt: { sort: 'desc', nulls: 'last' } },
          { updatedAt: 'desc' },
        ],
        include: orderInclude,
      }),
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

  const orders = [...activeOrders, ...todayCompleted, ...todayCancelled]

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
      />
    </div>
  )
}
