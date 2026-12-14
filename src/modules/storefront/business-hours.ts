import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'

export type BusinessHoursDayKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'

export interface BusinessHoursDay {
  enabled: boolean
  /** Formato 'HH:mm' en hora de México. */
  open: string
  /** Formato 'HH:mm' en hora de México. */
  close: string
}

export type WeeklyBusinessHours = Record<BusinessHoursDayKey, BusinessHoursDay>

export interface StoreScheduleStatus {
  hasSchedule: boolean
  isOpen: boolean
  canOrder: boolean
  statusLabel: string | null
}

export const BUSINESS_HOURS_DAY_KEYS: BusinessHoursDayKey[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
]

export const BUSINESS_HOURS_DAY_NAMES: Record<BusinessHoursDayKey, string> = {
  '0': 'Domingo',
  '1': 'Lunes',
  '2': 'Martes',
  '3': 'Miércoles',
  '4': 'Jueves',
  '5': 'Viernes',
  '6': 'Sábado',
}

export const DEFAULT_BUSINESS_HOURS: WeeklyBusinessHours = {
  '0': { enabled: true, open: '09:00', close: '18:00' },
  '1': { enabled: true, open: '09:00', close: '18:00' },
  '2': { enabled: true, open: '09:00', close: '18:00' },
  '3': { enabled: true, open: '09:00', close: '18:00' },
  '4': { enabled: true, open: '09:00', close: '18:00' },
  '5': { enabled: true, open: '09:00', close: '18:00' },
  '6': { enabled: true, open: '09:00', close: '18:00' },
}

function normalizeTime(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return fallback

  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return fallback

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return (hours || 0) * 60 + (minutes || 0)
}

function buildWeeklyHours(
  value: unknown,
  getMissingDay: (key: BusinessHoursDayKey) => BusinessHoursDay
): WeeklyBusinessHours {
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}

  const result = {} as WeeklyBusinessHours

  for (const key of BUSINESS_HOURS_DAY_KEYS) {
    const raw = source[key]
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const day = raw as Record<string, unknown>
      const fallback = DEFAULT_BUSINESS_HOURS[key]
      result[key] = {
        enabled: typeof day.enabled === 'boolean' ? day.enabled : false,
        open: normalizeTime(day.open, fallback.open),
        close: normalizeTime(day.close, fallback.close),
      }
    } else {
      result[key] = getMissingDay(key)
    }
  }

  return result
}

/** Devuelve un horario semanal completo para editar en UI (con defaults). */
export function normalizeWeeklyBusinessHours(
  value: unknown
): WeeklyBusinessHours {
  return buildWeeklyHours(value, (key) => ({
    ...DEFAULT_BUSINESS_HOURS[key],
  }))
}

/**
 * Interpreta el JSON almacenado en Store.businessHours.
 * Devuelve `null` cuando no hay un horario configurado (nulo, vacío o sin días).
 */
export function parseWeeklyBusinessHours(
  value: unknown
): WeeklyBusinessHours | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null

  const source = value as Record<string, unknown>
  const hasKnownDay = BUSINESS_HOURS_DAY_KEYS.some((key) => {
    const raw = source[key]
    return Boolean(raw && typeof raw === 'object' && !Array.isArray(raw))
  })
  if (!hasKnownDay) return null

  return buildWeeklyHours(source, (key) => ({
    enabled: false,
    open: DEFAULT_BUSINESS_HOURS[key].open,
    close: DEFAULT_BUSINESS_HOURS[key].close,
  }))
}

interface MexicoNowParts {
  /** 0 = domingo ... 6 = sábado. */
  weekday: number
  /** Minutos transcurridos desde medianoche en America/Mexico_City. */
  minutes: number
}

const mexicoPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MEXICO_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function getMexicoNowParts(now: Date): MexicoNowParts {
  const parts = mexicoPartsFormatter.formatToParts(now)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)

  const year = pick('year')
  const month = pick('month')
  const day = pick('day')
  const hour = pick('hour')
  const minute = pick('minute')

  return {
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
    minutes: hour * 60 + minute,
  }
}

/**
 * Evalúa si la tienda está abierta en este momento en America/Mexico_City.
 *
 * - Sin horario configurado: siempre abierta y permite pedidos.
 * - Con horario: calcula apertura del día, turnos nocturnos y el próximo
 *   horario de apertura cuando está cerrada.
 */
export function evaluateStoreSchedule(
  businessHours: unknown,
  acceptOrdersWhenClosed: boolean,
  now: Date = new Date()
): StoreScheduleStatus {
  const schedule = parseWeeklyBusinessHours(businessHours)
  if (!schedule) {
    return {
      hasSchedule: false,
      isOpen: true,
      canOrder: true,
      statusLabel: null,
    }
  }

  const { weekday, minutes } = getMexicoNowParts(now)
  const todayKey = String(weekday) as BusinessHoursDayKey
  const today = schedule[todayKey]
  const todayOpen = toMinutes(today.open)
  const todayClose = toMinutes(today.close)

  let isOpen = false

  if (today.enabled && todayOpen !== todayClose) {
    if (todayOpen < todayClose) {
      isOpen = minutes >= todayOpen && minutes < todayClose
    } else {
      // Turno nocturno que inicia hoy (ej. 18:00 a 02:00).
      isOpen = minutes >= todayOpen
    }
  }

  // Un turno nocturno iniciado ayer puede seguir abierto hoy de madrugada.
  if (!isOpen) {
    const yesterdayKey = String((weekday + 6) % 7) as BusinessHoursDayKey
    const yesterday = schedule[yesterdayKey]
    const yesterdayOpen = toMinutes(yesterday.open)
    const yesterdayClose = toMinutes(yesterday.close)
    if (
      yesterday.enabled &&
      yesterdayOpen > yesterdayClose &&
      minutes < yesterdayClose
    ) {
      isOpen = true
    }
  }

  if (isOpen) {
    return {
      hasSchedule: true,
      isOpen: true,
      canOrder: true,
      statusLabel: 'Abierto ahora',
    }
  }

  let nextOpenLabel: string | null = null

  for (let offset = 0; offset <= 7; offset += 1) {
    const dayKey = String((weekday + offset) % 7) as BusinessHoursDayKey
    const day = schedule[dayKey]
    if (!day.enabled) continue

    const openMinutes = toMinutes(day.open)
    const closeMinutes = toMinutes(day.close)
    if (openMinutes === closeMinutes) continue

    if (offset === 0 && minutes >= openMinutes) continue

    const dayLabel =
      offset === 0
        ? 'hoy'
        : offset === 1
          ? 'mañana'
          : `el ${BUSINESS_HOURS_DAY_NAMES[dayKey].toLowerCase()}`

    nextOpenLabel = `Cerrado · Abre ${dayLabel} a las ${day.open}`
    break
  }

  return {
    hasSchedule: true,
    isOpen: false,
    canOrder: acceptOrdersWhenClosed,
    statusLabel: nextOpenLabel ?? 'Cerrado',
  }
}
