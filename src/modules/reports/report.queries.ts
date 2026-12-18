import { prisma } from '@/src/lib/prisma'
import { getMexicoDateKey } from '@/src/lib/date-mx'
import {
  calculateShiftSummary,
  roundCurrency,
} from '@/src/modules/cash-register/cash.calculations'
import type { CashOrderForCalculation } from '@/src/modules/cash-register/cash.types'
import { getFinancialSummary } from '@/src/modules/finance/finance.queries'
import {
  getPaymentMethodLabel,
  type PaymentMethod,
} from '@/src/modules/orders/payment-method'
import {
  enumerateMexicoDateKeys,
  formatShortMexicoDateKey,
  getMexicoHour,
} from './report.date-range'
import type {
  CashShiftReportRow,
  ChannelBreakdownItem,
  DailySalesPoint,
  FulfillmentBreakdownItem,
  HourlySalesPoint,
  PaymentMethodBreakdownItem,
  ReportDateRange,
  ReportKpiDelta,
  SalesChannelKey,
  SalesReportData,
  TopCategoryRow,
  TopProductRow,
} from './report.types'

function normalizeCategoryKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function buildKpiDelta(current: number, previous: number): ReportKpiDelta {
  if (previous <= 0) {
    return {
      current: roundCurrency(current),
      previous: roundCurrency(previous),
      deltaPercent: current > 0 ? 100 : null,
    }
  }
  const delta = ((current - previous) / previous) * 100
  return {
    current: roundCurrency(current),
    previous: roundCurrency(previous),
    deltaPercent: Math.round(delta * 10) / 10,
  }
}

function toSharePercent(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0
  return Math.round((part / total) * 1000) / 10
}

function buildCompletedWhere(storeId: string, from: Date, to: Date) {
  return {
    storeId,
    status: 'COMPLETED' as const,
    OR: [
      { confirmedAt: { gte: from, lte: to } },
      { confirmedAt: null, createdAt: { gte: from, lte: to } },
    ],
  }
}

/**
 * Agrega métricas comerciales, productos, categorías, series diarias/horarias
 * y cortes de caja para `/reportes` en el rango solicitado.
 *
 * Convención de montos:
 * - Ingresos de ventas: `Order.status === 'COMPLETED'` usando `confirmedAt ?? createdAt`.
 * - En `OrderItem`, `unitPrice` ya incluye `addonsUnitTotal`, por lo que el
 *   ingreso bruto de línea es `Number(unitPrice) * quantity` (no se suma
 *   `addonsTotal` encima porque duplicaría extras).
 */
export async function getSalesReportData(
  storeId: string,
  range: ReportDateRange
): Promise<SalesReportData> {
  const now = new Date()

  const [
    store,
    financialSummary,
    completedOrders,
    previousOrders,
    cancelledOrders,
    products,
    categories,
    shiftsInRange,
  ] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      select: { name: true, slug: true, hasTables: true },
    }),
    getFinancialSummary(storeId, {
      from: range.from,
      to: range.to,
      label: range.label,
    }),
    prisma.order.findMany({
      where: buildCompletedWhere(storeId, range.from, range.to),
      orderBy: [
        { confirmedAt: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
      ],
      select: {
        id: true,
        totalAmount: true,
        paymentMethod: true,
        source: true,
        fulfillmentType: true,
        tableSessionId: true,
        discountAmount: true,
        tipAmount: true,
        deliveryFee: true,
        confirmedAt: true,
        createdAt: true,
        items: {
          select: {
            productId: true,
            productName: true,
            quantity: true,
            unitPrice: true,
          },
        },
      },
    }),
    prisma.order.findMany({
      where: buildCompletedWhere(storeId, range.previous.from, range.previous.to),
      select: {
        totalAmount: true,
        items: { select: { quantity: true } },
      },
    }),
    prisma.order.aggregate({
      where: {
        storeId,
        status: 'CANCELLED',
        updatedAt: { gte: range.from, lte: range.to },
      },
      _count: { _all: true },
      _sum: { totalAmount: true },
    }),
    prisma.product.findMany({
      where: { storeId, isInternalSupply: false },
      select: { id: true, category: true, unitCost: true },
    }),
    prisma.category.findMany({
      where: { storeId },
      select: { name: true, normalizedName: true },
    }),
    prisma.cashShift.findMany({
      where: {
        storeId,
        OR: [
          { openedAt: { gte: range.from, lte: range.to } },
          { closedAt: { gte: range.from, lte: range.to } },
          {
            status: 'OPEN',
            openedAt: { lte: range.to },
          },
        ],
      },
      orderBy: { openedAt: 'desc' },
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
      },
    }),
  ])

  const categoryNameByNormalized = new Map(
    categories.map((cat) => [cat.normalizedName, cat.name])
  )
  const productMetaMap = new Map(
    products.map((product) => {
      const rawCategory = product.category?.trim() ?? ''
      const resolvedCategory = rawCategory
        ? (categoryNameByNormalized.get(normalizeCategoryKey(rawCategory)) ??
            rawCategory)
        : 'Sin categoría'
      return [
        product.id,
        {
          category: resolvedCategory,
          unitCost: product.unitCost != null ? Number(product.unitCost) : null,
        },
      ]
    })
  )

  let currentRevenue = 0
  let currentUnits = 0
  let discountsTotal = 0
  let tipsTotal = 0
  let deliveryFeesTotal = 0

  const dayMap = new Map<string, { ordersCount: number; revenue: number }>()
  for (const dateKey of enumerateMexicoDateKeys(range.fromKey, range.toKey)) {
    dayMap.set(dateKey, { ordersCount: 0, revenue: 0 })
  }

  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    ordersCount: 0,
    revenue: 0,
  }))

  const paymentMap = new Map<
    PaymentMethod,
    { ordersCount: number; revenue: number }
  >([
    ['CASH', { ordersCount: 0, revenue: 0 }],
    ['TRANSFER', { ordersCount: 0, revenue: 0 }],
    ['CARD', { ordersCount: 0, revenue: 0 }],
  ])

  const channelMap = new Map<
    SalesChannelKey,
    { ordersCount: number; revenue: number }
  >([
    ['POS', { ordersCount: 0, revenue: 0 }],
    ['TABLES', { ordersCount: 0, revenue: 0 }],
    ['CATALOG', { ordersCount: 0, revenue: 0 }],
  ])

  const fulfillmentMap = new Map<
    'PICKUP' | 'DELIVERY',
    { ordersCount: number; revenue: number }
  >([
    ['PICKUP', { ordersCount: 0, revenue: 0 }],
    ['DELIVERY', { ordersCount: 0, revenue: 0 }],
  ])

  const productAgg = new Map<
    string,
    {
      productId: string | null
      productName: string
      category: string
      unitsSold: number
      grossRevenue: number
      unitCost: number | null
    }
  >()

  const categoryAgg = new Map<
    string,
    { unitsSold: number; grossRevenue: number; productKeys: Set<string> }
  >()

  for (const order of completedOrders) {
    const amount = Number(order.totalAmount)
    currentRevenue += amount
    discountsTotal += Number(order.discountAmount ?? 0)
    tipsTotal += Number(order.tipAmount ?? 0)
    deliveryFeesTotal += Number(order.deliveryFee ?? 0)

    const soldAt = order.confirmedAt ?? order.createdAt
    const dateKey = getMexicoDateKey(soldAt)
    const dayEntry = dayMap.get(dateKey)
    if (dayEntry) {
      dayEntry.ordersCount += 1
      dayEntry.revenue += amount
    }

    const hour = getMexicoHour(soldAt)
    hourBuckets[hour].ordersCount += 1
    hourBuckets[hour].revenue += amount

    const paymentEntry = paymentMap.get(order.paymentMethod)
    if (paymentEntry) {
      paymentEntry.ordersCount += 1
      paymentEntry.revenue += amount
    }

    const channelKey: SalesChannelKey =
      order.source === 'CATALOG'
        ? 'CATALOG'
        : order.tableSessionId
          ? 'TABLES'
          : 'POS'
    const channelEntry = channelMap.get(channelKey)!
    channelEntry.ordersCount += 1
    channelEntry.revenue += amount

    const fulfillmentEntry = fulfillmentMap.get(order.fulfillmentType)!
    fulfillmentEntry.ordersCount += 1
    fulfillmentEntry.revenue += amount

    for (const item of order.items) {
      const qty = Math.max(0, item.quantity)
      currentUnits += qty
      const lineRevenue = Number(item.unitPrice) * qty
      const meta = item.productId ? productMetaMap.get(item.productId) : undefined
      const category = meta?.category ?? 'Sin categoría'
      const productKey = item.productId ?? `name:${item.productName.trim().toLowerCase()}`

      const prodEntry = productAgg.get(productKey) ?? {
        productId: item.productId,
        productName: item.productName,
        category,
        unitsSold: 0,
        grossRevenue: 0,
        unitCost: meta?.unitCost ?? null,
      }
      prodEntry.unitsSold += qty
      prodEntry.grossRevenue += lineRevenue
      productAgg.set(productKey, prodEntry)

      const catEntry = categoryAgg.get(category) ?? {
        unitsSold: 0,
        grossRevenue: 0,
        productKeys: new Set<string>(),
      }
      catEntry.unitsSold += qty
      catEntry.grossRevenue += lineRevenue
      catEntry.productKeys.add(productKey)
      categoryAgg.set(category, catEntry)
    }
  }

  let previousRevenue = 0
  let previousUnits = 0
  for (const prev of previousOrders) {
    previousRevenue += Number(prev.totalAmount)
    for (const item of prev.items) {
      previousUnits += Math.max(0, item.quantity)
    }
  }

  const currentOrdersCount = completedOrders.length
  const previousOrdersCount = previousOrders.length
  const currentAvgTicket =
    currentOrdersCount > 0 ? currentRevenue / currentOrdersCount : 0
  const previousAvgTicket =
    previousOrdersCount > 0 ? previousRevenue / previousOrdersCount : 0

  const dailySeries: DailySalesPoint[] = Array.from(dayMap.entries()).map(
    ([dateKey, stats]) => ({
      dateKey,
      label: formatShortMexicoDateKey(dateKey),
      ordersCount: stats.ordersCount,
      revenue: roundCurrency(stats.revenue),
    })
  )

  const hourlySeries: HourlySalesPoint[] = hourBuckets.map((bucket) => ({
    hour: bucket.hour,
    label: `${String(bucket.hour).padStart(2, '0')}h`,
    ordersCount: bucket.ordersCount,
    revenue: roundCurrency(bucket.revenue),
  }))

  const roundedRevenue = roundCurrency(currentRevenue)

  const byPaymentMethod: PaymentMethodBreakdownItem[] = (
    ['CASH', 'TRANSFER', 'CARD'] as const
  ).map((method) => {
    const entry = paymentMap.get(method)!
    const revenue = roundCurrency(entry.revenue)
    return {
      method,
      label: getPaymentMethodLabel(method),
      ordersCount: entry.ordersCount,
      revenue,
      sharePercent: toSharePercent(revenue, roundedRevenue),
    }
  })

  const channelDefs: ReadonlyArray<{ key: SalesChannelKey; label: string }> = [
    { key: 'POS', label: 'Mostrador (POS)' },
    { key: 'TABLES', label: 'Mesas' },
    { key: 'CATALOG', label: 'Catálogo web' },
  ]
  const byChannel: ChannelBreakdownItem[] = channelDefs
    .filter((def) => def.key !== 'TABLES' || store.hasTables || channelMap.get('TABLES')!.ordersCount > 0)
    .map((def) => {
      const entry = channelMap.get(def.key)!
      const revenue = roundCurrency(entry.revenue)
      return {
        channel: def.key,
        label: def.label,
        ordersCount: entry.ordersCount,
        revenue,
        sharePercent: toSharePercent(revenue, roundedRevenue),
      }
    })

  const byFulfillment: FulfillmentBreakdownItem[] = (
    [
      { type: 'PICKUP', label: 'Recoger / Consumo local' },
      { type: 'DELIVERY', label: 'Envío a domicilio' },
    ] as const
  ).map((def) => {
    const entry = fulfillmentMap.get(def.type)!
    const revenue = roundCurrency(entry.revenue)
    return {
      type: def.type,
      label: def.label,
      ordersCount: entry.ordersCount,
      revenue,
      sharePercent: toSharePercent(revenue, roundedRevenue),
    }
  })

  const totalItemsGrossRevenue = Array.from(productAgg.values()).reduce(
    (sum, item) => sum + item.grossRevenue,
    0
  )

  const topProducts: TopProductRow[] = Array.from(productAgg.values())
    .map((entry) => {
      const grossRevenue = roundCurrency(entry.grossRevenue)
      const estimatedCost =
        entry.unitCost !== null
          ? roundCurrency(entry.unitCost * entry.unitsSold)
          : null
      const estimatedMargin =
        estimatedCost !== null
          ? roundCurrency(grossRevenue - estimatedCost)
          : null
      return {
        productId: entry.productId,
        productName: entry.productName,
        category: entry.category,
        unitsSold: entry.unitsSold,
        grossRevenue,
        unitCost: entry.unitCost !== null ? roundCurrency(entry.unitCost) : null,
        estimatedCost,
        estimatedMargin,
        sharePercent: toSharePercent(grossRevenue, totalItemsGrossRevenue),
      }
    })
    .sort((a, b) => b.grossRevenue - a.grossRevenue || b.unitsSold - a.unitsSold)

  const topCategories: TopCategoryRow[] = Array.from(categoryAgg.entries())
    .map(([category, entry]) => {
      const grossRevenue = roundCurrency(entry.grossRevenue)
      return {
        category,
        unitsSold: entry.unitsSold,
        grossRevenue,
        sharePercent: toSharePercent(grossRevenue, totalItemsGrossRevenue),
        productsCount: entry.productKeys.size,
      }
    })
    .sort((a, b) => b.grossRevenue - a.grossRevenue || b.unitsSold - a.unitsSold)

  // Cortes de caja en el rango: calculamos sus ventas reales reusando calculateShiftSummary.
  let shiftCalculationOrders: CashOrderForCalculation[] = []
  if (shiftsInRange.length > 0) {
    const openings = shiftsInRange.map((s) => s.openedAt)
    const shiftWindowStart = openings.reduce((min, d) => (d < min ? d : min))
    const hasOpenShift = shiftsInRange.some((s) => s.status === 'OPEN')
    const shiftWindowEnd = hasOpenShift
      ? now
      : shiftsInRange.reduce<Date>(
          (max, s) => (s.closedAt && s.closedAt > max ? s.closedAt : max),
          shiftWindowStart
        )
    const shiftIds = shiftsInRange.map((s) => s.id)

    const rawShiftOrders = await prisma.order.findMany({
      where: {
        storeId,
        status: 'COMPLETED',
        OR: [
          { cashShiftId: { in: shiftIds } },
          { confirmedAt: { gte: shiftWindowStart, lte: shiftWindowEnd } },
          {
            confirmedAt: null,
            createdAt: { gte: shiftWindowStart, lte: shiftWindowEnd },
          },
        ],
      },
      select: {
        status: true,
        totalAmount: true,
        paymentMethod: true,
        confirmedAt: true,
        createdAt: true,
        cashShiftId: true,
      },
    })

    shiftCalculationOrders = rawShiftOrders.map((order) => ({
      storeId,
      status: order.status,
      totalAmount: Number(order.totalAmount),
      paymentMethod: order.paymentMethod,
      confirmedAt: order.confirmedAt,
      createdAt: order.createdAt,
      cashShiftId: order.cashShiftId,
    }))
  }

  let totalCashIn = 0
  let totalCashOut = 0
  let totalDifference = 0
  let closedCount = 0
  let openCount = 0

  const shiftRows: CashShiftReportRow[] = shiftsInRange.map((shift) => {
    const summary = calculateShiftSummary(
      {
        id: shift.id,
        storeId,
        openingAmount: shift.openingAmount,
        openedAt: shift.openedAt,
        closedAt: shift.closedAt,
        countedCash: shift.countedCash,
      },
      shiftCalculationOrders,
      shift.movements.map((m) => ({ type: m.type, amount: m.amount })),
      now
    )

    if (shift.status === 'CLOSED') {
      closedCount += 1
      totalDifference += summary.difference ?? 0
    } else {
      openCount += 1
    }
    totalCashIn += summary.cashInTotal
    totalCashOut += summary.cashOutTotal

    return {
      id: shift.id,
      status: shift.status,
      openedAt: shift.openedAt.toISOString(),
      closedAt: shift.closedAt ? shift.closedAt.toISOString() : null,
      openingAmount: summary.openingAmount,
      cashSales: summary.cashSalesTotal,
      transferSales: summary.transferSalesTotal,
      cardSales: summary.cardSalesTotal,
      cashIn: summary.cashInTotal,
      cashOut: summary.cashOutTotal,
      expectedCash: summary.expectedCash,
      countedCash: summary.countedCash,
      difference: summary.difference,
      notes: shift.notes,
      movements: shift.movements.map((m) => ({
        id: m.id,
        type: m.type,
        amount: roundCurrency(m.amount),
        reason: m.reason,
        createdAt: m.createdAt.toISOString(),
      })),
    }
  })

  return {
    storeName: store.name,
    storeSlug: store.slug,
    hasTables: store.hasTables,
    range: {
      preset: range.preset,
      label: range.label,
      fromKey: range.fromKey,
      toKey: range.toKey,
      daysCount: range.daysCount,
      previousLabel: range.previous.label,
      previousFromKey: range.previous.fromKey,
      previousToKey: range.previous.toKey,
    },
    kpis: {
      revenue: buildKpiDelta(currentRevenue, previousRevenue),
      ordersCount: buildKpiDelta(currentOrdersCount, previousOrdersCount),
      averageTicket: buildKpiDelta(currentAvgTicket, previousAvgTicket),
      unitsSold: buildKpiDelta(currentUnits, previousUnits),
      discountsTotal: roundCurrency(discountsTotal),
      tipsTotal: roundCurrency(tipsTotal),
      deliveryFeesTotal: roundCurrency(deliveryFeesTotal),
      cancelledCount: cancelledOrders._count._all,
      cancelledAmount: roundCurrency(Number(cancelledOrders._sum.totalAmount ?? 0)),
    },
    financialSummary,
    dailySeries,
    hourlySeries,
    byPaymentMethod,
    byChannel,
    byFulfillment,
    topProducts,
    topCategories,
    cashShifts: {
      shiftsCount: shiftRows.length,
      closedCount,
      openCount,
      totalCashIn: roundCurrency(totalCashIn),
      totalCashOut: roundCurrency(totalCashOut),
      totalDifference: roundCurrency(totalDifference),
      shifts: shiftRows,
    },
  }
}
