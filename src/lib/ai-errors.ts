const SATURATED_MESSAGE =
  'El asistente de IA está saturado en este momento. Por favor intenta de nuevo en unos segundos.'
const QUOTA_MESSAGE =
  'Se alcanzó el límite temporal de consultas a la IA. Espera un minuto e intenta nuevamente.'
const AUTH_MESSAGE =
  'No se pudo conectar con el servicio de IA. Contacta a soporte.'
const NETWORK_MESSAGE =
  'La conexión tardó demasiado. Verifica tu internet e intenta de nuevo.'
const GENERIC_MESSAGE =
  'No pudimos procesar tu solicitud con IA en este momento. Intenta de nuevo.'

// Mensajes ya traducidos: así formatear dos veces no degrada el mensaje original.
const FRIENDLY_MESSAGES = new Set([
  SATURATED_MESSAGE,
  QUOTA_MESSAGE,
  AUTH_MESSAGE,
  NETWORK_MESSAGE,
  GENERIC_MESSAGE,
])

// Solo estos errores merecen un reintento automático (fallas transitorias).
const TRANSIENT_ERROR_PATTERN =
  /\b503\b|UNAVAILABLE|high demand|overloaded|\b429\b|RESOURCE_EXHAUSTED|ECONNRESET|fetch failed/i

const RETRY_DELAYS_MS = [800, 1600]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Extrae texto buscable de un error sin exponerlo al comerciante.
 * Incluye status/code/cause porque `@google/genai` puede lanzar ApiError con
 * los detalles anidados (p. ej. `{ error: { code: 503, status: 'UNAVAILABLE' } }`).
 */
function extractErrorText(error: unknown, depth = 0): string {
  if (depth > 3 || error == null) return ''

  if (typeof error === 'string') return error
  if (typeof error === 'number' || typeof error === 'boolean') return String(error)

  if (error instanceof Error) {
    const withMeta = error as Error & {
      status?: unknown
      code?: unknown
      cause?: unknown
    }

    return [
      error.name,
      error.message,
      withMeta.status != null ? String(withMeta.status) : '',
      withMeta.code != null ? String(withMeta.code) : '',
      withMeta.cause != null ? extractErrorText(withMeta.cause, depth + 1) : '',
    ]
      .filter(Boolean)
      .join(' ')
  }

  if (typeof error === 'object') {
    try {
      return JSON.stringify(error)
    } catch {
      return ''
    }
  }

  return ''
}

/** ¿Vale la pena reintentar? Solo saturación, cuota o cortes de red puntuales. */
export function isTransientGeminiError(error: unknown): boolean {
  return TRANSIENT_ERROR_PATTERN.test(extractErrorText(error))
}

/**
 * Ejecuta una llamada a Gemini reintentando solo errores transitorios
 * con espera exponencial corta (800 ms, 1600 ms).
 */
export async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  retries = 2
): Promise<T> {
  const maxRetries = Math.max(0, retries)
  let attempt = 0

  for (;;) {
    try {
      return await fn()
    } catch (error) {
      if (attempt >= maxRetries || !isTransientGeminiError(error)) {
        throw error
      }

      const delay =
        RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]
      await sleep(delay)
      attempt += 1
    }
  }
}

/**
 * Traduce cualquier fallo de IA a un mensaje claro en español.
 * Nunca devuelve JSON crudo, stacks ni mensajes técnicos.
 */
export function formatAiErrorMessage(error: unknown): string {
  const text = extractErrorText(error).trim()
  if (!text) return GENERIC_MESSAGE

  if (FRIENDLY_MESSAGES.has(text)) return text

  if (/\b401\b|\b403\b|API[_ ]?KEY|permission/i.test(text)) {
    return AUTH_MESSAGE
  }

  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(text)) {
    return QUOTA_MESSAGE
  }

  if (/\b503\b|UNAVAILABLE|high demand|overloaded/i.test(text)) {
    return SATURATED_MESSAGE
  }

  if (
    /AbortError|fetch failed|failed to fetch|load failed|network|ECONNRESET|ETIMEDOUT|timeout/i.test(
      text
    )
  ) {
    return NETWORK_MESSAGE
  }

  return GENERIC_MESSAGE
}
