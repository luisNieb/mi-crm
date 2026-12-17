import type { BusinessType } from '@/src/generated/prisma'

export type TicketPaperWidth = '58mm' | '80mm'

export type TicketChannel = 'COUNTER' | 'TABLE' | 'WEB'

export type TicketPaymentMethod = 'CASH' | 'TRANSFER' | 'CARD'

export interface StoreTicketSettings {
  name: string
  logoUrl: string | null
  address: string | null
  whatsappNumber: string | null
  businessType: BusinessType | null
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  brandColor: string
  ticketPaperWidth: TicketPaperWidth
  ticketFooterMessage: string | null
  showLogoOnTicket: boolean
}

export interface TicketAddon {
  id: string
  name: string
  price: number
}

export interface SaleTicketItem {
  id?: string
  productName: string
  color: string
  size: string
  quantity: number
  unitPrice: number
  selectedAddons: TicketAddon[]
  addonsTotal: number
  lineTotal: number
}

export interface SaleTicketData {
  kind: 'SALE'
  orderId: string | null
  folio: number
  folioLabel: string
  createdAt: string
  confirmedAt: string | null
  channel: TicketChannel
  channelLabel: string
  tableName: string | null
  customerName: string
  customerPhone: string | null
  status: string
  statusLabel: string
  isWholesale: boolean
  items: SaleTicketItem[]
  totalPieces: number
  subtotal: number
  discountAmount: number
  couponCode: string | null
  deliveryFee: number
  tipAmount: number
  totalAmount: number
  paymentMethod: TicketPaymentMethod | null
  paymentMethodLabel: string
  cashReceived: number | null
  changeGiven: number | null
  notes: string | null
  fulfillmentType: 'PICKUP' | 'DELIVERY'
  deliveryRecipient: string | null
  deliveryPhone: string | null
  deliveryStreet: string | null
  deliveryCity: string | null
  deliveryReferences: string | null
}

export interface ComandaTicketItem {
  id?: string
  productName: string
  color: string
  size: string
  quantity: number
  selectedAddons: TicketAddon[]
  notes: string | null
}

export interface ComandaTicketData {
  kind: 'COMANDA'
  orderId: string | null
  folio: number
  folioLabel: string
  createdAt: string
  channel: TicketChannel
  channelLabel: string
  tableName: string | null
  customerName: string
  status: string
  statusLabel: string
  items: ComandaTicketItem[]
  notes: string | null
  totalPieces: number
}

export interface PrecheckTicketItem {
  id?: string
  productName: string
  variantLabel: string | null
  quantity: number
  unitPrice: number
  selectedAddons: TicketAddon[]
  addonsTotal: number
  lineTotal: number
  roundNumber: number
  notes: string | null
}

export interface PrecheckSuggestedTip {
  percent: number
  amount: number
  total: number
}

export interface PrecheckTicketData {
  kind: 'PRECHECK'
  tableName: string
  guestName: string | null
  guestsCount: number
  openedByName: string | null
  openedAt: string
  generatedAt: string
  items: PrecheckTicketItem[]
  subtotal: number
  total: number
  suggestedTips: PrecheckSuggestedTip[]
  note: string
}

export interface ShiftReportMovement {
  type: 'IN' | 'OUT'
  amount: number
  reason: string
  createdAt: string
}

export interface ShiftReportTicketData {
  kind: 'SHIFT_REPORT'
  reportType: 'X' | 'Z'
  isLive: boolean
  shiftId: string
  openedAt: string
  closedAt: string | null
  generatedAt: string
  openingAmount: number
  cashSalesTotal: number
  transferSalesTotal: number
  cardSalesTotal: number
  totalSales: number
  cashInTotal: number
  cashOutTotal: number
  expectedCash: number
  countedCash: number | null
  difference: number | null
  movements: ShiftReportMovement[]
  notes: string | null
}

export type TicketData =
  | SaleTicketData
  | ComandaTicketData
  | PrecheckTicketData
  | ShiftReportTicketData

export type TicketKind = TicketData['kind']
