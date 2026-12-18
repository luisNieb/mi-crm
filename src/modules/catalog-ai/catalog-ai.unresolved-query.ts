export const MAX_UNRESOLVED_QUERY_LENGTH = 160
export const UNRESOLVED_QUERY_WINDOW_DAYS = 30
export const UNRESOLVED_QUERY_DISPLAY_LIMIT = 5

export type AssistantUnresolvedChannel = 'web' | 'whatsapp'

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const PHONE_PATTERN =
  /(?<![\d$,.])(?:\+\s*)?(?:\(\s*\d{2,4}\s*\)\s*[-()]?\s*|\d[\s()-]*){6,}\d(?![\d.,])/g

/**
 * Strips obvious PII (emails and phone numbers), collapses whitespace,
 * and caps the query string to `MAX_UNRESOLVED_QUERY_LENGTH` characters.
 */
export function sanitizeUnresolvedQueryText(rawText: string): string {
  if (typeof rawText !== 'string') return ''

  const cleaned = rawText
    .replace(EMAIL_PATTERN, ' ')
    .replace(PHONE_PATTERN, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return ''
  return cleaned.slice(0, MAX_UNRESOLVED_QUERY_LENGTH).trim()
}

export interface RawUnresolvedQueryRow {
  id: string
  channel: string
  queryText: string
  createdAt: Date
}

export interface AggregatedUnresolvedQuery {
  id: string
  channel: AssistantUnresolvedChannel
  queryText: string
  createdAt: string
  count: number
}

function normalizeChannel(channel: string): AssistantUnresolvedChannel {
  return channel === 'whatsapp' ? 'whatsapp' : 'web'
}

/**
 * Deduplicates recent unresolved queries (preserving most recent wording and
 * channel, counting repeated occurrences) up to `limit` items.
 */
export function aggregateRecentUnresolvedQueries(
  rows: readonly RawUnresolvedQueryRow[],
  limit = UNRESOLVED_QUERY_DISPLAY_LIMIT
): AggregatedUnresolvedQuery[] {
  if (limit <= 0 || rows.length === 0) return []

  const grouped = new Map<string, AggregatedUnresolvedQuery>()

  for (const row of rows) {
    const sanitized = sanitizeUnresolvedQueryText(row.queryText)
    if (!sanitized) continue

    const key = sanitized.toLowerCase()
    const existing = grouped.get(key)
    if (existing) {
      existing.count += 1
      continue
    }

    grouped.set(key, {
      id: row.id,
      channel: normalizeChannel(row.channel),
      queryText: sanitized,
      createdAt: row.createdAt.toISOString(),
      count: 1,
    })
  }

  return Array.from(grouped.values()).slice(0, limit)
}
