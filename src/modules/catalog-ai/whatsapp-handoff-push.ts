import type { StoreNotificationPayload } from '@/src/modules/notifications/notification.types'
import { formatWhatsappPhoneLabel } from './whatsapp-history'

const MAX_HANDOFF_SNIPPET_LENGTH = 80

function resolveHandoffTagSuffix(customerPhone: string): string {
  const digits = customerPhone.replace(/\D/g, '')
  if (digits.length >= 4) {
    return digits.slice(-4)
  }
  const sanitized = customerPhone.replace(/[^a-zA-Z0-9_-]/g, '').slice(-12)
  return sanitized || 'chat'
}

/**
 * Pure payload builder for WhatsApp bot-to-human handoff Web Push alerts.
 * Deduplicates repeated notifications for the same chat via a deterministic `tag`.
 */
export function buildWhatsappHandoffPushPayload(params: {
  customerPhone: string
  lastMessage?: string | null
}): StoreNotificationPayload {
  const formattedPhone = formatWhatsappPhoneLabel(params.customerPhone)
  const snippet = params.lastMessage
    ?.trim()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_HANDOFF_SNIPPET_LENGTH)
    .trim()

  return {
    type: 'WHATSAPP_HANDOFF',
    title: 'Cliente en espera (WhatsApp)',
    body: snippet
      ? `${formattedPhone} necesita atención humana: "${snippet}"`
      : `${formattedPhone} necesita atención humana.`,
    url: '/configuracion',
    tag: `whatsapp-handoff-${resolveHandoffTagSuffix(params.customerPhone)}`,
  }
}
