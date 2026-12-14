export type CouponDiscountType = 'PERCENT' | 'FIXED'

export interface CouponForCalculation {
  code?: string
  discountType: CouponDiscountType
  value: number
  minOrderAmount?: number | null
  expiresAt?: Date | string | null
  maxUses?: number | null
  usedCount?: number
  active?: boolean
}

export interface CouponValidationSuccess {
  valid: true
  discountAmount: number
  finalTotal: number
}

export interface CouponValidationFailure {
  valid: false
  error: string
  discountAmount: 0
  finalTotal: number
}

export type CouponValidationResult =
  | CouponValidationSuccess
  | CouponValidationFailure

export interface CouponSnapshot {
  discountType: CouponDiscountType
  value: number
  minOrderAmount: number | null
  expiresAt: string | null
  maxUses: number | null
  usedCount: number
  active: boolean
}

export interface CouponCartValidationResult {
  valid: boolean
  error?: string
  discountAmount: number
  finalTotal: number
  code: string
  coupon?: CouponSnapshot
}

export interface CouponAdminItem {
  id: string
  code: string
  discountType: CouponDiscountType
  value: number
  minOrderAmount: number | null
  expiresAt: string | null
  maxUses: number | null
  usedCount: number
  active: boolean
  createdAt: string
}
