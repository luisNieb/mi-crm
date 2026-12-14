/**
 * Utilidades de fecha/hora con zona horaria operativa fija.
 *
 * Los servidores de Vercel corren en UTC, pero el negocio opera en México
 * central. Calcular "hoy" con `new Date().setHours(0, 0, 0, 0)` en el servidor
 * produciría cortes a las 18:00/19:00 hora local y ocultaría ventas del día.
 * Estos helpers resuelven los límites del día directamente en
 * `America/Mexico_City`, sin depender de la zona horaria del proceso.
 */

/** Zona horaria con la que se registran y reportan las operaciones. */
export const STORE_TIME_ZONE = 'America/Mexico_City'

export interface LocalDayBounds {
  /** 00:00:00.000 del día en `America/Mexico_City`. */
  start: Date
  /** 23:59:59.999 del día en `America/Mexico_City`. */
  end: Date
}

interface ZonedParts {
  year: number
  /** 1-12 */
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: STORE_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function getZonedParts(date: Date): ZonedParts {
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

/** Desfase (ms) entre la zona operativa y UTC en un instante dado. */
function getZoneOffsetMs(instantMs: number): number {
  const parts = getZonedParts(new Date(instantMs))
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

/** Instante UTC que corresponde a una hora de reloj en la zona operativa. */
function zonedTimeToInstant(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms)
  // Primera aproximación y corrección: el desfase puede variar con el horario
  // de verano, así que recalculamos con el instante resultante.
  const firstGuess = wallAsUtc - getZoneOffsetMs(wallAsUtc)
  const corrected = wallAsUtc - getZoneOffsetMs(firstGuess)
  return new Date(corrected)
}

/** Inicio y fin del día operativo al que pertenece `date`. */
export function getLocalDayBounds(date: Date = new Date()): LocalDayBounds {
  const { year, month, day } = getZonedParts(date)

  return {
    start: zonedTimeToInstant(year, month, day, 0, 0, 0, 0),
    end: zonedTimeToInstant(year, month, day, 23, 59, 59, 999),
  }
}

/** Inicio y fin del día operativo actual en `America/Mexico_City`. */
export function getTodayLocalBounds(): LocalDayBounds {
  return getLocalDayBounds(new Date())
}

/** Clave `YYYY-MM-DD` del día operativo (útil para huellas de caché/polling). */
export function getLocalDayKey(date: Date = new Date()): string {
  const { year, month, day } = getZonedParts(date)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}
