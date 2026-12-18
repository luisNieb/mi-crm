import { prisma } from '@/src/lib/prisma'
import {
  UNRESOLVED_QUERY_DISPLAY_LIMIT,
  UNRESOLVED_QUERY_WINDOW_DAYS,
  aggregateRecentUnresolvedQueries,
  sanitizeUnresolvedQueryText,
  type AssistantUnresolvedChannel,
} from './catalog-ai.unresolved-query'
import type { UnresolvedAssistantQueryItem } from './catalog-ai.types'

const UNRESOLVED_QUERY_FETCH_LIMIT = 50
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Fire-and-forget recorder for customer questions that escalated to WhatsApp.
 * Strips PII before persisting and swallows errors so chat replies never fail.
 */
export async function recordUnresolvedAssistantQuery(params: {
  storeId: string
  channel: AssistantUnresolvedChannel
  queryText: string
}): Promise<void> {
  const sanitized = sanitizeUnresolvedQueryText(params.queryText)
  if (!sanitized) return

  try {
    await prisma.assistantUnresolvedQuery.create({
      data: {
        storeId: params.storeId,
        channel: params.channel,
        queryText: sanitized,
      },
    })
  } catch (error) {
    console.error('[catalog-ai] Failed to record unresolved query:', error)
  }
}

/**
 * Loads up to 5 recent deduplicated unresolved queries from the last 30 days
 * for a store's assistant settings view.
 */
export async function getRecentUnresolvedAssistantQueries(
  storeId: string
): Promise<UnresolvedAssistantQueryItem[]> {
  const since = new Date(
    Date.now() - UNRESOLVED_QUERY_WINDOW_DAYS * DAY_MS
  )

  const rows = await prisma.assistantUnresolvedQuery.findMany({
    where: {
      storeId,
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
    take: UNRESOLVED_QUERY_FETCH_LIMIT,
    select: {
      id: true,
      channel: true,
      queryText: true,
      createdAt: true,
    },
  })

  return aggregateRecentUnresolvedQueries(rows, UNRESOLVED_QUERY_DISPLAY_LIMIT)
}
