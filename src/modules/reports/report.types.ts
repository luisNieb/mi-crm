import type { FinancialSummary } from '@/src/modules/finance/finance.types'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'

export type ReportPreset = 'hoy' | 'ayer' | '7d' | '30d' | 'mes' | 'custom'

export type ReportExportKind = 'ventas' | 'productos' | 'cortes'

export interface ReportDateRange {
  preset: ReportPreset
  label: string
  fromKey: string
  toKey: string
  from: Date
  to: Date
  daysCount: number
  previous: {
    label: string
    fromKey: string
    toKey: string
    from: Date
    to: Date
  }
}

export interface SerializedReportRange {
  preset: ReportPreset
  label: string
  fromKey: string
  toKey: string
  daysCount: number
  previousLabel: string
  previousFromKey: string
  previousToKey: string
}

export interface ReportKpiDelta {
  current: number
  previous: number
  deltaPercent: number | null
}

export interface ReportKpis {
  revenue: ReportKpiDelta
  ordersCount: ReportKpiDelta
  averageTicket: ReportKpiDelta
  unitsSold: ReportKpiDelta
  discountsTotal: number
  tipsTotal: number
  deliveryFeesTotal: number
  cancelledCount: number
  cancelledAmount: number
}

export interface DailySalesPoint {
  dateKey: string
  label: string
  ordersCount: number
  revenue: number
}

export interface HourlySalesPoint {
  hour: number
  label: string
  ordersCount: number
  revenue: number
}

export interface PaymentMethodBreakdownItem {
  method: PaymentMethod
  label: string
  ordersCount: number
  revenue: number
  sharePercent: number
}

export type SalesChannelKey = 'POS' | 'TABLES' | 'CATALOG'

export interface ChannelBreakdownItem {
  channel: SalesChannelKey
  label: string
  ordersCount: number
  revenue: number
  sharePercent: number
}

export interface FulfillmentBreakdownItem {
  type: 'PICKUP' | 'DELIVERY'
  label: string
  ordersCount: number
  revenue: number
  sharePercent: number
}

export interface TopProductRow {
  productId: string | null
  productName: string
  category: string
  unitsSold: number
  grossRevenue: number
  unitCost: number | null
  estimatedCost: number | null
  estimatedMargin: number | null
  sharePercent: number
}

export interface TopCategoryRow {
  category: string
  unitsSold: number
  grossRevenue: number
  sharePercent: number
  productsCount: number
}

export interface CashShiftMovementRow {
  id: string
  type: 'IN' | 'OUT'
  amount: number
  reason: string
  createdAt: string
}

export interface CashShiftReportRow {
  id: string
  status: 'OPEN' | 'CLOSED'
  openedAt: string
  closedAt: string | null
  openingAmount: number
  cashSales: number
  transferSales: number
  cardSales: number
  cashIn: number
  cashOut: number
  expectedCash: number
  countedCash: number | null
  difference: number | null
  notes: string | null
  movements: CashShiftMovementRow[]
}

export interface CashShiftsSummary {
  shiftsCount: number
  closedCount: number
  openCount: number
  totalCashIn: number
  totalCashOut: number
  totalDifference: number
  shifts: CashShiftReportRow[]
}

export interface SalesReportData {
  storeName: string
  storeSlug: string
  hasTables: boolean
  range: SerializedReportRange
  kpis: ReportKpis
  financialSummary: FinancialSummary
  dailySeries: DailySalesPoint[]
  hourlySeries: HourlySalesPoint[]
  byPaymentMethod: PaymentMethodBreakdownItem[]
  byChannel: ChannelBreakdownItem[]
  byFulfillment: FulfillmentBreakdownItem[]
  topProducts: TopProductRow[]
  topCategories: TopCategoryRow[]
  cashShifts: CashShiftsSummary
}
