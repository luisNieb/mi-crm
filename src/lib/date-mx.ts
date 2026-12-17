/**
 * Cortes diarios en la zona horaria del negocio (`America/Mexico_City`).
 *
 * Los servidores de Vercel corren en UTC, por lo que `new Date().setHours(0, 0,
 * 0, 0)` corta el día a las 18:00/19:00 hora local y `toISOString().slice(0, 10)`
 * adelanta un día a toda venta registrada después de las 6:00 PM. Estas
 * utilidades resuelven "hoy", sus límites exactos y la clave de día usando
 * siempre la hora de México, sin depender de la zona del proceso.
 */

/** Zona horaria operativa del negocio. */
export const MEXICO_TIME_ZONE = 'America/Mexico_City'

export interface MexicoDayBounds {
  /** 00:00:00.000 del día en `America/Mexico_City` (instante UTC exacto). */
  start: Date
  /** 23:59:59.999 del día en `America/Mexico_City` (instante UTC exacto). */
  end: Date
}

interface MexicoParts {
  year: number
  /** 1-12 */
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MEXICO_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function getMexicoParts(date: Date): MexicoParts {
  const parts = partsFormatter.formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)

  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
    second: pick('second'),
  }
}

/** Desfase (ms) entre México y UTC en un instante dado. */
function getMexicoOffsetMs(instantMs: number): number {
  const parts = getMexicoParts(new Date(instantMs))
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  )
  // `formatToParts` no expone milisegundos: comparamos segundos exactos.
  return asUtc - Math.floor(instantMs / 1000) * 1000
}

/** Instante UTC que corresponde a una hora de reloj en México. */
function mexicoTimeToInstant(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms)
  // Primera aproximación y corrección: el desfase puede cambiar con el horario
  // de verano, así que lo recalculamos con el instante resultante.
  const firstGuess = wallAsUtc - getMexicoOffsetMs(wallAsUtc)
  return new Date(wallAsUtc - getMexicoOffsetMs(firstGuess))
}

const pad = (value: number) => String(value).padStart(2, '0')

/** Clave `YYYY-MM-DD` del día en hora de México (p. ej. `'2026-12-13'`). */
export function getMexicoDateKey(date: Date = new Date()): string {
  const { year, month, day } = getMexicoParts(date)
  return `${year}-${pad(month)}-${pad(day)}`
}

/**
 * Límites exactos del día mexicano al que pertenece `date`.
 *
 * Las 23:20 del 13 de diciembre en México (`2026-12-14T05:20:00.000Z`) caen
 * dentro del 13 de diciembre y no del 14.
 */
export function getMexicoDayBounds(date: Date = new Date()): MexicoDayBounds {
  const { year, month, day } = getMexicoParts(date)

  return {
    start: mexicoTimeToInstant(year, month, day, 0, 0, 0, 0),
    end: mexicoTimeToInstant(year, month, day, 23, 59, 59, 999),
  }
}

/**
 * Inicio del día mexicano desplazado `dayOffset` días (p. ej. `-6` para hace 6
 * días). Útil para ventanas de 7/30 días que respetan el calendario local.
 */
export function getMexicoDayStart(
  date: Date = new Date(),
  dayOffset = 0
): Date {
  const { year, month, day } = getMexicoParts(date)
  const normalized = new Date(Date.UTC(year, month - 1, day + dayOffset))

  return mexicoTimeToInstant(
    normalized.getUTCFullYear(),
    normalized.getUTCMonth() + 1,
    normalized.getUTCDate(),
    0,
    0,
    0,
    0
  )
}

/** Inicio del mes calendario mexicano al que pertenece `date`. */
export function getMexicoMonthStart(date: Date = new Date()): Date {
  const { year, month } = getMexicoParts(date)
  return mexicoTimeToInstant(year, month, 1, 0, 0, 0, 0)
}

export interface MexicoDateRange {
  /** Clave `YYYY-MM-DD` resuelta (la pedida o la de hoy si era inválida). */
  dateKey: string
  /** 00:00:00.000 de ese día en `America/Mexico_City`. */
  start: Date
  /** 23:59:59.999 de ese día en `America/Mexico_City`. */
  end: Date
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Resuelve el rango de un día mexicano a partir de una clave `YYYY-MM-DD`.
 * Devuelve `null` cuando la clave falta o no es una fecha real
 * (p. ej. `2026-02-31`), para distinguir "sin filtro" de "fecha inválida".
 */
export function tryParseMexicoDateKey(
  dateKey?: string
): MexicoDateRange | null {
  const match = dateKey ? DATE_KEY_PATTERN.exec(dateKey) : null
  if (!match || !dateKey) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  // Rechaza fechas inexistentes o desbordadas por Date (31 de febrero, etc.).
  const validation = new Date(Date.UTC(year, month - 1, day))
  const isValidDate =
    validation.getUTCFullYear() === year &&
    validation.getUTCMonth() === month - 1 &&
    validation.getUTCDate() === day

  if (!isValidDate) return null

  return {
    dateKey,
    start: mexicoTimeToInstant(year, month, day, 0, 0, 0, 0),
    end: mexicoTimeToInstant(year, month, day, 23, 59, 59, 999),
  }
}

/**
 * Resuelve el rango de un día mexicano a partir de una clave `YYYY-MM-DD`.
 * Si la clave falta o no es una fecha real (p. ej. `2026-02-31`), devuelve el
 * día actual en `America/Mexico_City`.
 */
export function parseMexicoDateKey(dateKey?: string): MexicoDateRange {
  const parsed = tryParseMexicoDateKey(dateKey)
  if (parsed) return parsed

  const bounds = getMexicoDayBounds()
  return {
    dateKey: getMexicoDateKey(),
    start: bounds.start,
    end: bounds.end,
  }
}
