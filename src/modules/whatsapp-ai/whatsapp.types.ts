export type WhatsAppMessageRole = 'user' | 'assistant'

export interface WhatsAppChatMessage {
  role: WhatsAppMessageRole
  content: string
}

export interface WhatsAppWebhookMessage {
  id?: string
  from?: string
  timestamp?: string
  type?: string
  text?: {
    body?: string
  }
}

export interface WhatsAppWebhookContact {
  wa_id?: string
  profile?: {
    name?: string
  }
}

export interface WhatsAppWebhookValue {
  messaging_product?: string
  metadata?: {
    display_phone_number?: string
    phone_number_id?: string
  }
  contacts?: WhatsAppWebhookContact[]
  messages?: WhatsAppWebhookMessage[]
  statuses?: unknown[]
}

export interface WhatsAppWebhookChange {
  field?: string
  value?: WhatsAppWebhookValue
}

export interface WhatsAppWebhookEntry {
  id?: string
  changes?: WhatsAppWebhookChange[]
}

export interface WhatsAppWebhookPayload {
  object?: string
  entry?: WhatsAppWebhookEntry[]
}

export interface IncomingWhatsAppTextMessage {
  phoneNumberId: string
  from: string
  messageId: string
  text: string
  timestamp?: string
  contactName?: string
}

export interface WhatsAppConversationState {
  botActive: boolean
  history: WhatsAppChatMessage[]
}

export interface WhatsAppTenantBase {
  tenantId: string
  phoneNumberId: string
  accessToken: string
}

export interface WhatsAppGenerateReplyInput<
  TTenant extends WhatsAppTenantBase = WhatsAppTenantBase,
> {
  tenant: TTenant
  message: IncomingWhatsAppTextMessage
  history: WhatsAppChatMessage[]
}

export interface WhatsAppGenerateReplyResult {
  reply: string
  shouldHandoff?: boolean
}

export interface WhatsAppAgentAdapter<
  TTenant extends WhatsAppTenantBase = WhatsAppTenantBase,
> {
  resolveTenant(phoneNumberId: string): Promise<TTenant | null>
  getConversation(
    tenantId: string,
    customerPhone: string
  ): Promise<WhatsAppConversationState>
  saveConversation(
    tenantId: string,
    customerPhone: string,
    data: WhatsAppConversationState
  ): Promise<void>
  consumeQuota?(tenantId: string): Promise<boolean>
  refundQuota?(tenantId: string): Promise<void>
  generateReply(
    input: WhatsAppGenerateReplyInput<TTenant>
  ): Promise<WhatsAppGenerateReplyResult>
}

export interface WhatsAppOrchestratorOptions {
  maxHistoryMessages?: number
  graphVersion?: string
  quotaExceededMessage?: string | null
  deduplicateMessages?: boolean
  fetchImpl?: typeof fetch
}

export type WhatsAppHandleReason =
  | 'ignored'
  | 'duplicate'
  | 'unknown_tenant'
  | 'bot_paused'
  | 'quota_exceeded'
  | 'replied'
  | 'error'

export interface WhatsAppHandleResult {
  handled: boolean
  reason: WhatsAppHandleReason
  tenantId?: string
  customerPhone?: string
  shouldHandoff?: boolean
  error?: string
}
