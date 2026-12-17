import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { getStoreLabels, resolvePriceLabels } from '@/src/lib/store-labels'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { PosClient } from '@/src/modules/pos/PosClient'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'

// Depende de la sesión y del catálogo interno de la tienda.
export const instant = false

export default async function VenderPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'pos')

  const [store, products, openCashShift] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: user.store.id },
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
        wholesaleRuleType: true,
        wholesaleMinPieces: true,
        wholesaleMinAmount: true,
        enableOrderNotes: true,
        trackStock: true,
        loyaltyEnabled: true,
        loyaltyType: true,
        loyaltyTarget: true,
        loyaltyRewardDescription: true,
        loyaltyRewardDiscount: true,
      },
    }),
    prisma.product.findMany({
      where: {
        storeId: user.store.id,
        isActive: true,
        isInternalSupply: false,
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        category: true,
        retailPrice: true,
        wholesalePrice: true,
        processedImage: true,
        trackStock: true,
        variants: true,
        addons: {
          where: { isAvailable: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            name: true,
            price: true,
            isAvailable: true,
            sortOrder: true,
          },
        },
      },
    }),
    prisma.cashShift.findFirst({
      where: { storeId: user.store.id, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      select: { id: true },
    }),
  ])

  const labels = getStoreLabels(store)
  const priceLabels = resolvePriceLabels(store)

  const posProducts = products.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.category,
    retailPrice: Number(product.retailPrice),
    wholesalePrice: Number(product.wholesalePrice),
    processedImage: product.processedImage,
    trackStock: product.trackStock,
    variants: normalizeStoredVariants(product.variants),
    addons: product.addons.map((addon) => ({
      id: addon.id,
      name: addon.name,
      price: Number(addon.price),
      isAvailable: addon.isAvailable,
      sortOrder: addon.sortOrder,
    })),
  }))

  return (
    <div className="mx-auto w-full max-w-7xl pt-1">
      <PosClient
        products={posProducts}
        labels={{
          opt1: labels.opt1,
          opt2: labels.opt2,
          retailLabel: priceLabels.retailPriceLabel,
          wholesaleLabel: priceLabels.wholesalePriceLabel,
        }}
        trackStock={store.trackStock}
        hasOpenCashShift={Boolean(openCashShift)}
        enableOrderNotes={store.enableOrderNotes}
        primaryColor={store.primaryColor}
        pricingStore={{
          businessType: store.businessType,
          wholesaleRuleType: store.wholesaleRuleType,
          wholesaleMinPieces: store.wholesaleMinPieces,
          wholesaleMinAmount: store.wholesaleMinAmount
            ? Number(store.wholesaleMinAmount)
            : null,
          wholesaleMinQty: store.wholesaleMinPieces,
          retailPriceLabel: priceLabels.retailPriceLabel,
          wholesalePriceLabel: priceLabels.wholesalePriceLabel,
          option1Label: labels.opt1,
          option2Label: labels.opt2,
          trackStock: store.trackStock,
        }}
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
        loyalty={{
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS',
          loyaltyTarget: store.loyaltyTarget,
          loyaltyRewardDescription: store.loyaltyRewardDescription,
          loyaltyRewardDiscount: store.loyaltyRewardDiscount,
        }}
      />
    </div>
  )
}
