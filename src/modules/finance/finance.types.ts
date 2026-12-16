export interface FinancialSummaryChannelBreakdown {
  counter: number
  tables: number
  catalog: number
}

export interface FinancialSummaryCategoryBreakdown {
  category: string
  amount: number
}

export interface FinancialSummary {
  range: {
    from: string
    to: string
    label: string
  }
  sales: {
    total: number
    cash: number
    transfer: number
    card: number
    ordersCount: number
    byChannel: FinancialSummaryChannelBreakdown
  }
  investments: {
    total: number
    initial: number
    restocks: number
    unitsAdded: number
    count: number
  }
  expenses: {
    total: number
    count: number
    byCategory: FinancialSummaryCategoryBreakdown[]
  }
  netBalance: number
  expectedCash: {
    hasOpenShift: boolean
    shiftOpenedAt: string | null
    openingAmount: number
    cashSales: number
    cashIn: number
    cashOut: number
    expectedCash: number
    operatingExpensesFromCash: number
    restockPurchasesFromCash: number
  }
}

export interface LowStockInventoryItem {
  id: string
  name: string
  category: string | null
  isInternalSupply: boolean
  stock: number
  threshold: number
}
