import { getMexicoMonthStart } from '@/src/lib/date-mx'
import { prisma } from '@/src/lib/prisma'

const STORE_WINDOW_MINUTE_MS = 60_000
const STORE_WINDOW_MINUTE_MAX = 10
const STORE_WINDOW_HOUR_MS = 60 * 60_000
const STORE_WINDOW_HOUR_MAX = 40

const GLOBAL_IP_WINDOW_MS = 10 * 60_000
const GLOBAL_IP_WINDOW_MAX = 60
const MAX_TRACKED_KEYS = 2000

const storeIpBuckets = new Map<string, number[]>()
const globalIpBuckets = new Map<string, number[]>()

export interface IpRateLimitResult {
  allowed: boolean
  retryAfterSeconds?: number
}

export type QuotaConsumeResult =
  | { ok: true }
  | { ok: false; reason: 'disabled' | 'limit_reached' }

export type AssistantQuotaChannel = 'web' | 'whatsapp'

export function getClientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }

  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 64)

  return 'unknown'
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
  limits: Array<{ windowMs: number; maxRequests: number }>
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

/**
 * Limitador en memoria por ventana deslizante para el endpoint público del chat.
 * Protege contra ráfagas por IP+tienda e IPs rotando slugs.
 */
export function checkPublicChatIpRateLimit(
  ip: string,
  storeSlug: string
): IpRateLimitResult {
  const nowMs = Date.now()
  pruneMapBuckets(storeIpBuckets, STORE_WINDOW_HOUR_MS, nowMs)
  pruneMapBuckets(globalIpBuckets, GLOBAL_IP_WINDOW_MS, nowMs)

  const globalCheck = checkWindow(globalIpBuckets, ip, nowMs, [
    { windowMs: GLOBAL_IP_WINDOW_MS, maxRequests: GLOBAL_IP_WINDOW_MAX },
  ])
  if (!globalCheck.allowed) {
    return {
      allowed: false,
      retryAfterSeconds: globalCheck.retryAfterSeconds,
    }
  }

  const storeKey = `${ip}:${storeSlug}`
  const storeCheck = checkWindow(storeIpBuckets, storeKey, nowMs, [
    { windowMs: STORE_WINDOW_MINUTE_MS, maxRequests: STORE_WINDOW_MINUTE_MAX },
    { windowMs: STORE_WINDOW_HOUR_MS, maxRequests: STORE_WINDOW_HOUR_MAX },
  ])
  if (!storeCheck.allowed) {
    return {
      allowed: false,
      retryAfterSeconds: storeCheck.retryAfterSeconds,
    }
  }

  globalIpBuckets.set(ip, [...globalCheck.activeTimestamps, nowMs])
  storeIpBuckets.set(storeKey, [...storeCheck.activeTimestamps, nowMs])

  return { allowed: true }
}

/**
 * Reinicia el contador si ya inició un nuevo mes calendario en México y
 * consume atómicamente 1 mensaje del cupo mensual de la tienda.
 */
export async function consumeStoreAssistantQuota(
  storeId: string,
  channel: AssistantQuotaChannel = 'web'
): Promise<QuotaConsumeResult> {
  const now = new Date()
  const monthStart = getMexicoMonthStart(now)

  return prisma.$transaction(async (tx) => {
    await tx.storeAssistantConfig.updateMany({
      where: {
        storeId,
        usageResetAt: { lt: monthStart },
      },
      data: {
        monthlyMessagesUsed: 0,
        usageResetAt: now,
      },
    })

    const updatedCount =
      channel === 'whatsapp'
        ? await tx.$executeRaw`
            UPDATE "StoreAssistantConfig"
            SET "monthlyMessagesUsed" = "monthlyMessagesUsed" + 1,
                "updatedAt" = NOW()
            WHERE "storeId" = ${storeId}
              AND "whatsappBotEnabled" = true
              AND "monthlyMessagesUsed" < "monthlyMessageLimit"
          `
        : await tx.$executeRaw`
            UPDATE "StoreAssistantConfig"
            SET "monthlyMessagesUsed" = "monthlyMessagesUsed" + 1,
                "updatedAt" = NOW()
            WHERE "storeId" = ${storeId}
              AND "enabled" = true
              AND "monthlyMessagesUsed" < "monthlyMessageLimit"
          `

    if (updatedCount > 0) {
      return { ok: true }
    }

    const current = await tx.storeAssistantConfig.findUnique({
      where: { storeId },
      select: { enabled: true, whatsappBotEnabled: true },
    })

    const isChannelEnabled =
      channel === 'whatsapp'
        ? Boolean(current?.whatsappBotEnabled)
        : Boolean(current?.enabled)

    if (!current || !isChannelEnabled) {
      return { ok: false, reason: 'disabled' }
    }

    return { ok: false, reason: 'limit_reached' }
  })
}

/**
 * Devuelve 1 mensaje al contador mensual si la llamada a Gemini falló antes de responder.
 */
export async function refundStoreAssistantQuota(storeId: string): Promise<void> {
  try {
    await prisma.$executeRaw`
      UPDATE "StoreAssistantConfig"
      SET "monthlyMessagesUsed" = GREATEST(0, "monthlyMessagesUsed" - 1),
          "updatedAt" = NOW()
      WHERE "storeId" = ${storeId}
    `
  } catch {
    // No bloquear la respuesta de error si falla el reembolso de cuota.
  }
}
