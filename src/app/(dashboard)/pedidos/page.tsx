import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { getStoreLabels, resolvePriceLabels } from '@/src/lib/store-labels'
import { ColorVariant } from '@/src/types/catalog'
import { PedidosOperaciones } from '@/src/modules/orders/conponents/PedidosOperaciones'

// Depende de la sesión y de las comandas en tiempo real.
export const instant = false

export default async function PedidosPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const [store, activeOrders, recentHistory, products] = await Promise.all([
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
    // Todas las comandas activas deben estar visibles, sin límite de ventana.
    prisma.order.findMany({
      where: {
        storeId: user.store.id,
        status: { in: ['PENDING', 'PREPARING'] },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        items: true,
        customer: { select: { totalOrders: true, totalSpent: true } },
      },
    }),
    prisma.order.findMany({
      where: {
        storeId: user.store.id,
        status: { in: ['COMPLETED', 'CANCELLED'] },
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
  ])

  const orders = [...activeOrders, ...recentHistory]

  const serializedOrders = orders.map((order) => ({
    id: order.id,
    folio: order.folio,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    status: order.status,
    source: order.source,
    isWholesale: order.isWholesale,
    totalAmount: Number(order.totalAmount),
    notes: order.notes,
    createdAt: order.createdAt.toISOString(),
    confirmedAt: order.confirmedAt ? order.confirmedAt.toISOString() : null,
    customerStats: order.customer
      ? {
          totalOrders: order.customer.totalOrders,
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
    <div className="pt-1">
      <PedidosOperaciones
        orders={serializedOrders}
        catalogProducts={catalogProducts}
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
      />
    </div>
  )
}
