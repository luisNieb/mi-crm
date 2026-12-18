import type {
  IncomingWhatsAppTextMessage,
  WhatsAppWebhookPayload,
} from './whatsapp.types'

export interface SearchParamsLike {
  get(name: string): string | null
}

export type WebhookHandshakeResult =
  | { valid: true; status: 200; challenge: string }
  | { valid: false; status: 403; error: string }

/**
 * Valida el handshake inicial (GET) de verificación del webhook de Meta.
 */
export function verifyWebhookHandshake(
  searchParams: SearchParamsLike,
  verifyToken: string | undefined | null
): WebhookHandshakeResult {
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  const expectedToken = verifyToken?.trim() ?? ''
  if (!expectedToken) {
    return {
      valid: false,
      status: 403,
      error: 'Webhook verify token is not configured.',
    }
  }

  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return {
      valid: true,
      status: 200,
      challenge,
    }
  }

  return {
    valid: false,
    status: 403,
    error: 'Invalid webhook verification parameters.',
  }
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Extrae todos los mensajes entrantes de texto desde un payload de Meta,
 * ignorando actualizaciones de estado (`statuses`) y tipos no textuales.
 */
export function parseIncomingTextMessages(
  payload: unknown
): IncomingWhatsAppTextMessage[] {
  if (!isObjectRecord(payload)) return []

  const webhook = payload as WhatsAppWebhookPayload
  if (
    webhook.object &&
    webhook.object !== 'whatsapp_business_account'
  ) {
    return []
  }

  const entries = Array.isArray(webhook.entry) ? webhook.entry : []
  const parsed: IncomingWhatsAppTextMessage[] = []

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : []
    for (const change of changes) {
      const value = change?.value
      if (!value || !Array.isArray(value.messages) || value.messages.length === 0) {
        continue
      }

      const phoneNumberId = value.metadata?.phone_number_id?.trim()
      if (!phoneNumberId) continue

      const contacts = Array.isArray(value.contacts) ? value.contacts : []

      for (const msg of value.messages) {
        if (msg?.type !== 'text') continue

        const from = msg.from?.trim()
        const messageId = msg.id?.trim()
        const body = msg.text?.body?.trim()
        if (!from || !messageId || !body) continue

        const matchedContact =
          contacts.find((contact) => contact?.wa_id?.trim() === from) ??
          contacts[0]
        const contactName = matchedContact?.profile?.name?.trim() || undefined

        parsed.push({
          phoneNumberId,
          from,
          messageId,
          text: body,
          timestamp: msg.timestamp?.trim() || undefined,
          contactName,
        })
      }
    }
  }

  return parsed
}

/**
 * Extrae el primer mensaje entrante de texto desde un payload de Meta,
 * o `null` cuando el webhook corresponde a un cambio de estado o mensaje no textual.
 */
export function parseIncomingTextMessage(
  payload: unknown
): IncomingWhatsAppTextMessage | null {
  return parseIncomingTextMessages(payload)[0] ?? null
}
