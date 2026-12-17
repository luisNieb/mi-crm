import { prisma } from '@/src/lib/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import { getStoreLabels, resolvePriceLabels } from '@/src/lib/store-labels'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'
import {
  roundCurrency,
  serializeSession,
} from './table.service'
import type {
  StoreTableSetupItem,
  TablePendingRound,
  TablePendingRoundItem,
  TablesBoardData,
  TableSessionDTO,
} from './table.types'

export async function listStoreTablesForSetup(
  storeId: string
): Promise<StoreTableSetupItem[]> {
  const tables = await prisma.storeTable.findMany({
    where: { storeId },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      capacity: true,
      status: true,
      sortOrder: true,
      sessions: {
        where: { status: { in: ['OPEN', 'BILL_REQUESTED'] } },
        select: { id: true },
        take: 1,
      },
    },
  })

  return tables.map((table) => ({
    id: table.id,
    name: table.name,
    capacity: table.capacity,
    status: table.status,
    sortOrder: table.sortOrder,
    hasOpenSession: table.sessions.length > 0,
  }))
}

export async function getPendingTableRounds(
  storeId: string
): Promise<TablePendingRound[]> {
  const items = await prisma.tableSessionItem.findMany({
    where: {
      status: 'PENDING_KITCHEN',
      session: {
        storeId,
        status: { in: ['OPEN', 'BILL_REQUESTED'] },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      sessionId: true,
      productId: true,
      productName: true,
      variantLabel: true,
      quantity: true,
      unitPrice: true,
      selectedAddons: true,
      addonsTotal: true,
      notes: true,
      roundNumber: true,
      createdAt: true,
      session: {
        select: {
          id: true,
          tableId: true,
          guestName: true,
          openedByName: true,
          openedAt: true,
          table: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  })

  const groups = new Map<string, TablePendingRound>()

  for (const item of items) {
    const key = `${item.sessionId}::${item.roundNumber}`
    const lineTotal = roundCurrency(
      Number(item.unitPrice) * Math.max(0, item.quantity)
    )
    const itemDto: TablePendingRoundItem = {
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      variantLabel: item.variantLabel,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      selectedAddons: parseSelectedAddonsSnapshot(item.selectedAddons),
      addonsTotal: Number(item.addonsTotal ?? 0),
      notes: item.notes,
      createdAt: item.createdAt.toISOString(),
    }

    const existing = groups.get(key)
    if (existing) {
      existing.items.push(itemDto)
      existing.total = roundCurrency(existing.total + lineTotal)
      if (item.createdAt.toISOString() < existing.sentAt) {
        existing.sentAt = item.createdAt.toISOString()
      }
    } else {
      groups.set(key, {
        sessionId: item.sessionId,
        tableId: item.session.tableId,
        tableName: item.session.table.name,
        guestName: item.session.guestName,
        openedByName: item.session.openedByName,
        openedAt: item.session.openedAt.toISOString(),
        roundNumber: item.roundNumber,
        sentAt: item.createdAt.toISOString(),
        items: [itemDto],
        total: lineTotal,
      })
    }
  }

  return Array.from(groups.values()).sort((a, b) =>
    a.sentAt.localeCompare(b.sentAt)
  )
}

export async function getTablesBoardData(
  storeId: string
): Promise<TablesBoardData> {
  const [store, products, tables, coupons, openCashShift] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      select: {
        name: true,
        primaryColor: true,
        businessType: true,
        whatsappNumber: true,
        logoUrl: true,
        address: true,
        option1Label: true,
        option2Label: true,
        retailPriceLabel: true,
        wholesalePriceLabel: true,
        ticketPaperWidth: true,
        ticketFooterMessage: true,
        showLogoOnTicket: true,
        trackStock: true,
        loyaltyEnabled: true,
        loyaltyType: true,
        loyaltyTarget: true,
        loyaltyRewardDescription: true,
        loyaltyRewardDiscount: true,
      },
    }),
    prisma.product.findMany({
      where: { storeId, isActive: true, isInternalSupply: false },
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
    prisma.storeTable.findMany({
      where: { storeId, status: { not: 'INACTIVE' } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        capacity: true,
        status: true,
        sortOrder: true,
        sessions: {
          where: { status: { in: ['OPEN', 'BILL_REQUESTED'] } },
          orderBy: { openedAt: 'desc' },
          take: 1,
          select: {
            id: true,
            storeId: true,
            tableId: true,
            guestName: true,
            guestsCount: true,
            status: true,
            notes: true,
            openedByName: true,
            openedAt: true,
            closedAt: true,
            items: {
              orderBy: [{ roundNumber: 'asc' }, { createdAt: 'asc' }],
              select: {
                id: true,
                productId: true,
                variantId: true,
                productName: true,
                variantLabel: true,
                quantity: true,
                paidQuantity: true,
                unitPrice: true,
                selectedAddons: true,
                addonsTotal: true,
                roundNumber: true,
                notes: true,
                status: true,
                createdAt: true,
              },
            },
          },
        },
      },
    }),
    prisma.coupon.findMany({
      where: { storeId, active: true },
      orderBy: { createdAt: 'desc' },
      select: {
        code: true,
        discountType: true,
        value: true,
        minOrderAmount: true,
        expiresAt: true,
        maxUses: true,
        usedCount: true,
        active: true,
      },
    }),
    prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      select: { id: true },
    }),
  ])

  const labels = getStoreLabels(store)
  const priceLabels = resolvePriceLabels(store)

  return {
    storeName: store.name,
    primaryColor: store.primaryColor,
    businessType: store.businessType,
    whatsappNumber: store.whatsappNumber,
    trackStock: store.trackStock,
    hasOpenCashShift: Boolean(openCashShift),
    loyalty: {
      loyaltyEnabled: store.loyaltyEnabled,
      loyaltyType: store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS',
      loyaltyTarget: store.loyaltyTarget,
      loyaltyRewardDescription: store.loyaltyRewardDescription,
      loyaltyRewardDiscount: store.loyaltyRewardDiscount,
    },
    ticketSettings: mapStoreToTicketSettings(store),
    labels: {
      opt1: labels.opt1,
      opt2: labels.opt2,
      retailLabel: priceLabels.retailPriceLabel,
      wholesaleLabel: priceLabels.wholesalePriceLabel,
    },
    coupons: coupons.map((coupon) => ({
      code: coupon.code,
      discountType: coupon.discountType,
      value: coupon.value,
      minOrderAmount: coupon.minOrderAmount,
      expiresAt: coupon.expiresAt ? coupon.expiresAt.toISOString() : null,
      maxUses: coupon.maxUses,
      usedCount: coupon.usedCount,
      active: coupon.active,
    })),
    products: products.map((product) => ({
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
    })),
    tables: tables.map((table) => {
      const activeSession = table.sessions[0]
      const session: TableSessionDTO | null = activeSession
        ? serializeSession(
            activeSession as unknown as Parameters<typeof serializeSession>[0]
          )
        : null

      return {
        id: table.id,
        name: table.name,
        capacity: table.capacity,
        status: table.status,
        sortOrder: table.sortOrder,
        session,
      }
    }),
  }
}
