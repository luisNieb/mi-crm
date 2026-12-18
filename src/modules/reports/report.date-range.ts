import {
  MEXICO_TIME_ZONE,
  getMexicoDateKey,
  getMexicoDayStart,
  getMexicoMonthStart,
  tryParseMexicoDateKey,
} from '@/src/lib/date-mx'
import { formatMexicoDateKey } from '@/src/modules/cash-register/cash.format'
import type { ReportDateRange, ReportPreset } from './report.types'

const MAX_CUSTOM_RANGE_DAYS = 365

const ALLOWED_PRESETS: readonly ReportPreset[] = [
  'hoy',
  'ayer',
  '7d',
  '30d',
  'mes',
  'custom',
]

const mexicoHourFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MEXICO_TIME_ZONE,
  hourCycle: 'h23',
  hour: '2-digit',
})

const shortDayFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
})

function parseDateKeyToUtcMs(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

function formatUtcMsToDateKey(utcMs: number): string {
  const date = new Date(utcMs)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function shiftMexicoDateKey(dateKey: string, deltaDays: number): string {
  const baseMs = parseDateKeyToUtcMs(dateKey)
  const date = new Date(baseMs)
  return formatUtcMsToDateKey(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + deltaDays)
  )
}

export function countInclusiveDays(fromKey: string, toKey: string): number {
  const diffMs = parseDateKeyToUtcMs(toKey) - parseDateKeyToUtcMs(fromKey)
  return Math.max(1, Math.round(diffMs / 86_400_000) + 1)
}

export function formatShortMexicoDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return shortDayFormatter.format(new Date(Date.UTC(year, month - 1, day)))
}

export function enumerateMexicoDateKeys(fromKey: string, toKey: string): string[] {
  const totalDays = countInclusiveDays(fromKey, toKey)
  const keys: string[] = []
  for (let i = 0; i < totalDays; i += 1) {
    keys.push(shiftMexicoDateKey(fromKey, i))
  }
  return keys
}

export function getMexicoHour(date: Date): number {
  const parts = mexicoHourFormatter.formatToParts(date)
  const hourValue = parts.find((part) => part.type === 'hour')?.value ?? '0'
  const parsed = Number.parseInt(hourValue, 10)
  if (!Number.isFinite(parsed)) return 0
  return parsed === 24 ? 0 : Math.min(23, Math.max(0, parsed))
}

export function parseReportPreset(value?: string | null): ReportPreset {
  const normalized = value?.trim().toLowerCase()
  return (
    ALLOWED_PRESETS.find((preset) => preset === normalized) ?? 'mes'
  )
}

function buildRangeFromKeys(
  preset: ReportPreset,
  label: string,
  fromKey: string,
  toKey: string
): ReportDateRange {
  const orderedFromKey = fromKey <= toKey ? fromKey : toKey
  const orderedToKey = fromKey <= toKey ? toKey : fromKey

  const daysCount = countInclusiveDays(orderedFromKey, orderedToKey)
  const clampedFromKey =
    daysCount > MAX_CUSTOM_RANGE_DAYS
      ? shiftMexicoDateKey(orderedToKey, -(MAX_CUSTOM_RANGE_DAYS - 1))
      : orderedFromKey
  const resolvedDays = countInclusiveDays(clampedFromKey, orderedToKey)

  const fromRange = tryParseMexicoDateKey(clampedFromKey)
  const toRange = tryParseMexicoDateKey(orderedToKey)
  if (!fromRange || !toRange) {
    throw new Error('Rango de fechas inválido.')
  }

  const prevToKey = shiftMexicoDateKey(clampedFromKey, -1)
  const prevFromKey = shiftMexicoDateKey(clampedFromKey, -resolvedDays)
  const prevFromRange = tryParseMexicoDateKey(prevFromKey)!
  const prevToRange = tryParseMexicoDateKey(prevToKey)!

  const previousLabel =
    resolvedDays === 1
      ? formatMexicoDateKey(prevFromKey)
      : `${formatShortMexicoDateKey(prevFromKey)} – ${formatShortMexicoDateKey(prevToKey)}`

  return {
    preset,
    label,
    fromKey: clampedFromKey,
    toKey: orderedToKey,
    from: fromRange.start,
    to: toRange.end,
    daysCount: resolvedDays,
    previous: {
      label: previousLabel,
      fromKey: prevFromKey,
      toKey: prevToKey,
      from: prevFromRange.start,
      to: prevToRange.end,
    },
  }
}

/**
 * Resuelve un rango de fechas en `America/Mexico_City` junto con su periodo
 * inmediatamente anterior (misma duración) para comparar variaciones.
 */
export function resolveReportDateRange(input: {
  rango?: string | null
  desde?: string | null
  hasta?: string | null
  now?: Date
}): ReportDateRange {
  const now = input.now ?? new Date()
  const todayKey = getMexicoDateKey(now)
  const hasCustomDates = Boolean(
    tryParseMexicoDateKey(input.desde ?? undefined) &&
      tryParseMexicoDateKey(input.hasta ?? undefined)
  )
  const preset =
    input.rango === 'custom' || (!input.rango && hasCustomDates)
      ? 'custom'
      : parseReportPreset(input.rango)

  switch (preset) {
    case 'hoy':
      return buildRangeFromKeys('hoy', 'Hoy', todayKey, todayKey)
    case 'ayer': {
      const yesterdayKey = getMexicoDateKey(getMexicoDayStart(now, -1))
      return buildRangeFromKeys('ayer', 'Ayer', yesterdayKey, yesterdayKey)
    }
    case '7d': {
      const startKey = getMexicoDateKey(getMexicoDayStart(now, -6))
      return buildRangeFromKeys('7d', 'Últimos 7 días', startKey, todayKey)
    }
    case '30d': {
      const startKey = getMexicoDateKey(getMexicoDayStart(now, -29))
      return buildRangeFromKeys('30d', 'Últimos 30 días', startKey, todayKey)
    }
    case 'custom': {
      const parsedFrom = tryParseMexicoDateKey(input.desde ?? undefined)
      const parsedTo = tryParseMexicoDateKey(input.hasta ?? undefined)
      if (parsedFrom && parsedTo) {
        const orderedFrom =
          parsedFrom.dateKey <= parsedTo.dateKey
            ? parsedFrom.dateKey
            : parsedTo.dateKey
        const orderedTo =
          parsedFrom.dateKey <= parsedTo.dateKey
            ? parsedTo.dateKey
            : parsedFrom.dateKey
        const label =
          orderedFrom === orderedTo
            ? formatMexicoDateKey(orderedFrom)
            : `${formatShortMexicoDateKey(orderedFrom)} – ${formatShortMexicoDateKey(orderedTo)}`
        return buildRangeFromKeys('custom', label, orderedFrom, orderedTo)
      }
      // Si faltan fechas válidas en custom, caemos al mes actual.
      const monthStartKey = getMexicoDateKey(getMexicoMonthStart(now))
      return buildRangeFromKeys('mes', 'Este mes', monthStartKey, todayKey)
    }
    case 'mes':
    default: {
      const monthStartKey = getMexicoDateKey(getMexicoMonthStart(now))
      return buildRangeFromKeys('mes', 'Este mes', monthStartKey, todayKey)
    }
  }
}
