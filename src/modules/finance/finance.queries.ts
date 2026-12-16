import { prisma } from '@/src/lib/prisma'
import { getMexicoMonthStart } from '@/src/lib/date-mx'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import {
  calculateShiftSummary,
  roundCurrency,
} from '@/src/modules/cash-register/cash.calculations'
import type { CashOrderForCalculation } from '@/src/modules/cash-register/cash.types'
import {
  getRawTotalProductStock,
  resolveLowStockThreshold,
} from '@/src/modules/inventory/stock.service'
import type {
  FinancialSummary,
  FinancialSummaryCategoryBreakdown,
  LowStockInventoryItem,
} from './finance.types'

export interface FinancialSummaryOptions {
  from?: Date
  to?: Date
  label?: string
}

export async function getFinancialSummary(
  storeId: string,
  options: FinancialSummaryOptions = {}
): Promise<FinancialSummary> {
  const now = new Date()
  const from = options.from ?? getMexicoMonthStart(now)
  const to = options.to ?? now
  const label = options.label ?? 'Este mes'

  const [orders, restocks, expenses, activeShift] = await Promise.all([
    prisma.order.findMany({
      where: {
        storeId,
        status: 'COMPLETED',
        OR: [
          { confirmedAt: { gte: from, lte: to } },
          { confirmedAt: null, createdAt: { gte: from, lte: to } },
        ],
      },
      select: {
        totalAmount: true,
        paymentMethod: true,
        source: true,
        tableSessionId: true,
      },
    }),
    prisma.inventoryRestock.findMany({
      where: { storeId, createdAt: { gte: from, lte: to } },
      select: {
        totalCost: true,
        quantityAdded: true,
        isInitial: true,
        deductedFromCash: true,
      },
    }),
    prisma.cashExpense.findMany({
      where: { storeId, createdAt: { gte: from, lte: to } },
      select: { amount: true, category: true },
    }),
    prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      include: {
        movements: { select: { type: true, amount: true } },
        expenses: { select: { amount: true } },
        inventoryRestocks: {
          where: { deductedFromCash: true },
          select: { totalCost: true },
        },
      },
    }),
  ])

  let shiftOrders: CashOrderForCalculation[] = []
  if (activeShift) {
    const shiftWindowEnd = new Date()
    const shiftOrdersRaw = await prisma.order.findMany({
      where: {
        storeId,
        status: 'COMPLETED',
        OR: [
          { cashShiftId: activeShift.id },
          {
            confirmedAt: {
              gte: activeShift.openedAt,
              lte: shiftWindowEnd,
            },
          },
          {
            confirmedAt: null,
            createdAt: {
              gte: activeShift.openedAt,
              lte: shiftWindowEnd,
            },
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
    shiftOrders = shiftOrdersRaw.map((order) => ({
      storeId,
      status: order.status,
      totalAmount: Number(order.totalAmount),
      paymentMethod: order.paymentMethod,
      confirmedAt: order.confirmedAt,
      createdAt: order.createdAt,
      cashShiftId: order.cashShiftId,
    }))
  }

  let salesTotal = 0
  let cashSales = 0
  let transferSales = 0
  let cardSales = 0
  let counterSales = 0
  let tableSales = 0
  let catalogSales = 0

  for (const order of orders) {
    const amount = Number(order.totalAmount)
    salesTotal += amount

    if (order.paymentMethod === 'TRANSFER') {
      transferSales += amount
    } else if (order.paymentMethod === 'CARD') {
      cardSales += amount
    } else {
      cashSales += amount
    }

    if (order.source === 'CATALOG') {
      catalogSales += amount
    } else if (order.tableSessionId) {
      tableSales += amount
    } else {
      counterSales += amount
    }
  }

  let investmentsTotal = 0
  let initialInvestment = 0
  let restockInvestment = 0
  let unitsAdded = 0

  for (const restock of restocks) {
    const cost = Number(restock.totalCost)
    investmentsTotal += cost
    unitsAdded += restock.quantityAdded
    if (restock.isInitial) {
      initialInvestment += cost
    } else {
      restockInvestment += cost
    }
  }

  let expensesTotal = 0
  const expenseByCategory = new Map<string, number>()

  for (const expense of expenses) {
    const amount = Number(expense.amount)
    expensesTotal += amount
    expenseByCategory.set(
      expense.category,
      (expenseByCategory.get(expense.category) ?? 0) + amount
    )
  }

  const expensesByCategory: FinancialSummaryCategoryBreakdown[] = Array.from(
    expenseByCategory.entries()
  )
    .map(([category, amount]) => ({
      category,
      amount: roundCurrency(amount),
    }))
    .sort((a, b) => b.amount - a.amount)

  let expectedCash = {
    hasOpenShift: false,
    shiftOpenedAt: null as string | null,
    openingAmount: 0,
    cashSales: 0,
    cashIn: 0,
    cashOut: 0,
    expectedCash: 0,
    operatingExpensesFromCash: 0,
    restockPurchasesFromCash: 0,
  }

  if (activeShift) {
    const shiftSummary = calculateShiftSummary(
      {
        id: activeShift.id,
        storeId,
        openingAmount: activeShift.openingAmount,
        openedAt: activeShift.openedAt,
        closedAt: null,
      },
      shiftOrders,
      activeShift.movements.map((movement) => ({
        type: movement.type,
        amount: movement.amount,
      })),
      now
    )

    expectedCash = {
      hasOpenShift: true,
      shiftOpenedAt: activeShift.openedAt.toISOString(),
      openingAmount: shiftSummary.openingAmount,
      cashSales: shiftSummary.cashSalesTotal,
      cashIn: shiftSummary.cashInTotal,
      cashOut: shiftSummary.cashOutTotal,
      expectedCash: shiftSummary.expectedCash,
      operatingExpensesFromCash: roundCurrency(
        activeShift.expenses.reduce(
          (total, expense) => total + Number(expense.amount),
          0
        )
      ),
      restockPurchasesFromCash: roundCurrency(
        activeShift.inventoryRestocks.reduce(
          (total, restock) => total + Number(restock.totalCost),
          0
        )
      ),
    }
  }

  const totalSales = roundCurrency(salesTotal)
  const totalInvestments = roundCurrency(investmentsTotal)
  const totalExpenses = roundCurrency(expensesTotal)

  return {
    range: {
      from: from.toISOString(),
      to: to.toISOString(),
      label,
    },
    sales: {
      total: totalSales,
      cash: roundCurrency(cashSales),
      transfer: roundCurrency(transferSales),
      card: roundCurrency(cardSales),
      ordersCount: orders.length,
      byChannel: {
        counter: roundCurrency(counterSales),
        tables: roundCurrency(tableSales),
        catalog: roundCurrency(catalogSales),
      },
    },
    investments: {
      total: totalInvestments,
      initial: roundCurrency(initialInvestment),
      restocks: roundCurrency(restockInvestment),
      unitsAdded,
      count: restocks.length,
    },
    expenses: {
      total: totalExpenses,
      count: expenses.length,
      byCategory: expensesByCategory,
    },
    netBalance: roundCurrency(totalSales - totalInvestments - totalExpenses),
    expectedCash,
  }
}

export async function getLowStockInventory(
  storeId: string
): Promise<LowStockInventoryItem[]> {
  const products = await prisma.product.findMany({
    where: { storeId, isActive: true, trackStock: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      category: true,
      isInternalSupply: true,
      lowStockThreshold: true,
      variants: true,
    },
  })

  return products
    .map((product) => {
      const variants = normalizeStoredVariants(product.variants)
      const stock = getRawTotalProductStock(variants)
      const threshold = resolveLowStockThreshold(product)
      if (threshold === null) return null
      if (stock > threshold) return null
      return {
        id: product.id,
        name: product.name,
        category: product.category,
        isInternalSupply: product.isInternalSupply,
        stock,
        threshold,
      }
    })
    .filter((item): item is LowStockInventoryItem => Boolean(item))
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 12)
}
