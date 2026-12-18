import { formatPhone } from './loyalty.phone'
import type {
  CheckoutCustomerLookupCustomer,
  LoyaltyType,
  PublicCustomerLoyaltySnapshot,
} from './loyalty.types'

function normalizeLoyaltyType(value: string | null | undefined): LoyaltyType {
  return value === 'POINTS' ? 'POINTS' : 'STAMPS'
}

const STORE_WINDOW_MINUTE_MS = 60_000
const STORE_WINDOW_MINUTE_MAX = 10
const STORE_WINDOW_FIFTEEN_MIN_MS = 15 * 60_000
const STORE_WINDOW_FIFTEEN_MIN_MAX = 30

const GLOBAL_IP_WINDOW_MS = 10 * 60_000
const GLOBAL_IP_WINDOW_MAX = 50
const MAX_TRACKED_KEYS = 2000

export const LOYALTY_LOOKUP_RATE_LIMIT_MESSAGE =
  'Demasiadas consultas en poco tiempo. Espera unos segundos e intenta de nuevo.'

export interface HeaderReader {
  get(name: string): string | null
}

export interface LoyaltyRateLimitResult {
  allowed: boolean
  retryAfterSeconds?: number
}

interface RateLimitWindow {
  windowMs: number
  maxRequests: number
}

function pruneMapBuckets(
  map: Map<string, number[]>,
  windowMs: number,
  nowMs: number
) {
  if (map.size <= MAX_TRACKED_KEYS) return
  const cutoff = nowMs - windowMs
  for (const [key, timestamps] of map.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff)
    if (active.length === 0) {
      map.delete(key)
    } else {
      map.set(key, active)
    }
  }
}

function checkWindow(
  map: Map<string, number[]>,
  key: string,
  nowMs: number,
  limits: readonly RateLimitWindow[]
): { allowed: boolean; retryAfterSeconds: number; activeTimestamps: number[] } {
  const maxWindowMs = Math.max(...limits.map((limit) => limit.windowMs))
  const cutoff = nowMs - maxWindowMs
  const recent = (map.get(key) ?? []).filter((ts) => ts > cutoff)

  for (const limit of limits) {
    const windowStart = nowMs - limit.windowMs
    const hitsInWindow = recent.filter((ts) => ts > windowStart)
    if (hitsInWindow.length >= limit.maxRequests) {
      const oldestInWindow = hitsInWindow[0] ?? nowMs
      const retryMs = Math.max(1000, oldestInWindow + limit.windowMs - nowMs)
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        activeTimestamps: recent,
      }
    }
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    activeTimestamps: recent,
  }
}

export function extractClientIpFromHeaders(headers: HeaderReader): string {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }

  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 64)

  return 'unknown'
}

export interface LoyaltyLookupRateLimiterOptions {
  storeMinuteMax?: number
  storeFifteenMinMax?: number
  globalIpTenMinMax?: number
}

/**
 * Crea un limitador en memoria por ventana deslizante para consultas públicas
 * de lealtad y autocompletado por teléfono, acotado por IP y tienda.
 */
export function createLoyaltyLookupRateLimiter(
  options: LoyaltyLookupRateLimiterOptions = {}
) {
  const storeIpBuckets = new Map<string, number[]>()
  const globalIpBuckets = new Map<string, number[]>()

  const storeLimits: RateLimitWindow[] = [
    {
      windowMs: STORE_WINDOW_MINUTE_MS,
      maxRequests: options.storeMinuteMax ?? STORE_WINDOW_MINUTE_MAX,
    },
    {
      windowMs: STORE_WINDOW_FIFTEEN_MIN_MS,
      maxRequests: options.storeFifteenMinMax ?? STORE_WINDOW_FIFTEEN_MIN_MAX,
    },
  ]

  const globalLimits: RateLimitWindow[] = [
    {
      windowMs: GLOBAL_IP_WINDOW_MS,
      maxRequests: options.globalIpTenMinMax ?? GLOBAL_IP_WINDOW_MAX,
    },
  ]

  return {
    check(
      clientIp: string,
      storeSlug: string,
      nowMs = Date.now()
    ): LoyaltyRateLimitResult {
      const safeIp = clientIp.trim().slice(0, 64) || 'unknown'
      const safeSlug = storeSlug.trim().toLowerCase().slice(0, 80) || 'default'
      const storeKey = `${safeIp}::${safeSlug}`

      pruneMapBuckets(storeIpBuckets, STORE_WINDOW_FIFTEEN_MIN_MS, nowMs)
      pruneMapBuckets(globalIpBuckets, GLOBAL_IP_WINDOW_MS, nowMs)

      const storeCheck = checkWindow(storeIpBuckets, storeKey, nowMs, storeLimits)
      if (!storeCheck.allowed) {
        return {
          allowed: false,
          retryAfterSeconds: storeCheck.retryAfterSeconds,
        }
      }

      const globalCheck = checkWindow(
        globalIpBuckets,
        safeIp,
        nowMs,
        globalLimits
      )
      if (!globalCheck.allowed) {
        return {
          allowed: false,
          retryAfterSeconds: globalCheck.retryAfterSeconds,
        }
      }

      storeIpBuckets.set(storeKey, [...storeCheck.activeTimestamps, nowMs])
      globalIpBuckets.set(safeIp, [...globalCheck.activeTimestamps, nowMs])
      return { allowed: true }
    },
  }
}

const defaultLoyaltyLookupRateLimiter = createLoyaltyLookupRateLimiter()

export function checkLoyaltyLookupRateLimit(
  clientIp: string,
  storeSlug: string,
  nowMs = Date.now()
): LoyaltyRateLimitResult {
  return defaultLoyaltyLookupRateLimiter.check(clientIp, storeSlug, nowMs)
}

/**
 * Enmascara el nombre completo para respuestas públicas sin autenticación:
 * conserva el nombre de pila y solo la inicial del segundo término (si existe).
 */
export function maskCustomerName(rawName: string | null | undefined): string {
  const cleaned = (rawName ?? '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'Cliente'

  const parts = cleaned.split(' ')
  const first = parts[0] ?? ''
  if (parts.length === 1) {
    return first
  }

  const secondInitial = parts[1]?.charAt(0).toUpperCase()
  return secondInitial ? `${first} ${secondInitial}.` : first
}

export interface RedactableCustomerRecord {
  id: string
  name: string
  phone: string
  deliveryAddress: string | null
  stampsCount: number
  pointsBalance: number
}

export interface RedactableStoreLoyaltyConfig {
  loyaltyEnabled: boolean
  loyaltyType: string | null | undefined
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}

function buildPublicCustomerBase(
  customer: RedactableCustomerRecord,
  store: RedactableStoreLoyaltyConfig
): CheckoutCustomerLookupCustomer {
  const loyaltyType = normalizeLoyaltyType(store.loyaltyType)
  const loyaltyTarget = Math.max(1, Math.floor(store.loyaltyTarget || 1))
  const balance =
    loyaltyType === 'STAMPS' ? customer.stampsCount : customer.pointsBalance

  return {
    id: customer.id,
    displayName: maskCustomerName(customer.name),
    phone: formatPhone(customer.phone),
    hasSavedAddress: Boolean(customer.deliveryAddress?.trim()),
    stampsCount: customer.stampsCount,
    pointsBalance: customer.pointsBalance,
    canRedeem: store.loyaltyEnabled && balance >= loyaltyTarget,
    loyaltyType,
    loyaltyTarget,
    loyaltyRewardDescription: store.loyaltyRewardDescription,
    loyaltyRewardDiscount: store.loyaltyRewardDiscount,
  }
}

export function toPublicCheckoutCustomer(
  customer: RedactableCustomerRecord,
  store: RedactableStoreLoyaltyConfig
): CheckoutCustomerLookupCustomer {
  return buildPublicCustomerBase(customer, store)
}

export function toPublicCustomerLoyaltySnapshot(
  customer: RedactableCustomerRecord,
  store: RedactableStoreLoyaltyConfig
): PublicCustomerLoyaltySnapshot {
  return buildPublicCustomerBase(customer, store)
}
