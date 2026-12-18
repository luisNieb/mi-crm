export type LoyaltyType = 'STAMPS' | 'POINTS'

export interface LoyaltySettings {
  loyaltyEnabled: boolean
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  loyaltyRewardDescription: string
  loyaltyRewardDiscount: number
}

export interface LoyaltyProgramConfig {
  loyaltyEnabled: boolean
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}

export interface CustomerSnapshot {
  id: string
  name: string
  phone: string
  deliveryAddress: string | null
  deliveryReferences: string | null
  stampsCount: number
  pointsBalance: number
  totalSpent: number
  ordersCount: number
  lastVisitAt: string | null
  createdAt: string
}

export interface CustomerLoyaltyInfo {
  canRedeem: boolean
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}

export type CustomerLoyaltySnapshot = CustomerSnapshot & CustomerLoyaltyInfo

export interface PublicCustomerLoyaltySnapshot extends CustomerLoyaltyInfo {
  id: string
  displayName: string
  phone: string
  hasSavedAddress: boolean
  stampsCount: number
  pointsBalance: number
}

export interface CheckoutCustomerLookupCustomer {
  id: string
  displayName: string
  phone: string
  hasSavedAddress: boolean
  stampsCount: number
  pointsBalance: number
  canRedeem: boolean
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}

export interface LoyaltyProgress {
  type: LoyaltyType
  current: number
  target: number
  remaining: number
  isRewardReady: boolean
  /** Porcentaje entre 0 y 1 para barras de progreso. */
  ratio: number
}

export interface LoyaltySettingsActionResult {
  success?: true
  error?: string
}

export type LookupOrRegisterCustomerResult =
  | { success: true; found: true; customer: PublicCustomerLoyaltySnapshot }
  | { success: true; found: false }
  | { error: string }

export type UpdateCustomerProfileResult =
  | { success: true; customer: CustomerSnapshot }
  | { error: string }

export type SearchCustomersForPosResult =
  | { success: true; customers: CustomerSnapshot[] }
  | { error: string }

export type QuickCreateCustomerResult =
  | { success: true; customer: CustomerSnapshot; existing: boolean }
  | { error: string }

export type AdjustCustomerLoyaltyResult =
  | { success: true; customer: CustomerSnapshot }
  | { error: string }
