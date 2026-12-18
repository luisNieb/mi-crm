export const MAX_WHATSAPP_HISTORY_MESSAGES = 6

export interface WhatsAppStoredMessage {
  role: 'user' | 'assistant'
  content: string
}

/**
 * Parses the rolling JSON history stored on `WhatsappConversation.historyJson`
 * safely, dropping malformed or empty entries and capping at 6 messages.
 */
export function parseWhatsappHistoryJson(
  rawJson: string
): WhatsAppStoredMessage[] {
  try {
    const parsed = JSON.parse(rawJson) as unknown
    if (!Array.isArray(parsed)) return []

    return parsed
      .filter(
        (entry): entry is { role: unknown; content: unknown } =>
          Boolean(entry) && typeof entry === 'object'
      )
      .map((entry) => ({
        role:
          entry.role === 'assistant'
            ? ('assistant' as const)
            : ('user' as const),
        content: typeof entry.content === 'string' ? entry.content.trim() : '',
      }))
      .filter((entry) => entry.content.length > 0)
      .slice(-MAX_WHATSAPP_HISTORY_MESSAGES)
  } catch {
    return []
  }
}

/**
 * Formats a WhatsApp phone identifier for compact owner-panel display while
 * falling back cleanly for non-standard identifiers.
 */
export function formatWhatsappPhoneLabel(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('52')) {
    return `+52 ${digits.slice(2, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`
  }
  if (digits.length === 13 && digits.startsWith('521')) {
    return `+52 ${digits.slice(3, 5)} ${digits.slice(5, 9)} ${digits.slice(9)}`
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`
  }
  return rawPhone.trim() || 'Cliente WhatsApp'
}
