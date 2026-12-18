export const DEFAULT_WHATSAPP_GRAPH_VERSION = 'v21.0'

export interface SendWhatsAppTextParams {
  phoneNumberId: string
  accessToken: string
  to: string
  body: string
  graphVersion?: string
  fetchImpl?: typeof fetch
}

export interface SendWhatsAppTextResult {
  messageId?: string
  raw?: unknown
}

export class WhatsAppApiError extends Error {
  readonly status: number
  readonly details?: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'WhatsAppApiError'
    this.status = status
    this.details = details
  }
}

/**
 * Envía un mensaje de texto saliente mediante la WhatsApp Cloud API de Meta.
 */
export async function sendWhatsAppText(
  params: SendWhatsAppTextParams
): Promise<SendWhatsAppTextResult> {
  const phoneNumberId = params.phoneNumberId.trim()
  const accessToken = params.accessToken.trim()
  const to = params.to.trim()
  const body = params.body.trim()

  if (!phoneNumberId || !accessToken || !to || !body) {
    throw new Error(
      'sendWhatsAppText requires phoneNumberId, accessToken, to, and body.'
    )
  }

  const graphVersion = params.graphVersion?.trim() || DEFAULT_WHATSAPP_GRAPH_VERSION
  const fetchFn = params.fetchImpl ?? fetch
  const endpoint = `https://graph.facebook.com/${encodeURIComponent(graphVersion)}/${encodeURIComponent(phoneNumberId)}/messages`

  const response = await fetchFn(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: {
        preview_url: false,
        body,
      },
    }),
  })

  const raw = await response.json().catch(() => null)

  if (!response.ok) {
    const errorMessage =
      raw &&
      typeof raw === 'object' &&
      'error' in raw &&
      raw.error &&
      typeof raw.error === 'object' &&
      'message' in raw.error &&
      typeof raw.error.message === 'string'
        ? raw.error.message
        : `WhatsApp Cloud API request failed with status ${response.status}`

    throw new WhatsAppApiError(errorMessage, response.status, raw)
  }

  const messageId =
    raw &&
    typeof raw === 'object' &&
    'messages' in raw &&
    Array.isArray(raw.messages) &&
    raw.messages[0] &&
    typeof raw.messages[0] === 'object' &&
    'id' in raw.messages[0] &&
    typeof raw.messages[0].id === 'string'
      ? raw.messages[0].id
      : undefined

  return { messageId, raw }
}
