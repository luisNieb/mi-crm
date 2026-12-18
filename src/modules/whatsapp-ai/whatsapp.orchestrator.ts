import { sendWhatsAppText } from './whatsapp.client'
import { parseIncomingTextMessages } from './whatsapp.parser'
import type {
  IncomingWhatsAppTextMessage,
  WhatsAppAgentAdapter,
  WhatsAppChatMessage,
  WhatsAppHandleResult,
  WhatsAppOrchestratorOptions,
  WhatsAppTenantBase,
} from './whatsapp.types'

const DEFAULT_MAX_HISTORY = 6
const DEDUP_TTL_MS = 5 * 60_000
const MAX_DEDUP_ENTRIES = 2000

const processedMessageIds = new Map<string, number>()

function pruneProcessedIds(nowMs: number) {
  if (processedMessageIds.size <= MAX_DEDUP_ENTRIES) return
  for (const [id, expiresAt] of processedMessageIds.entries()) {
    if (expiresAt <= nowMs) {
      processedMessageIds.delete(id)
    }
  }
  if (processedMessageIds.size > MAX_DEDUP_ENTRIES) {
    const oldest = processedMessageIds.keys().next().value
    if (oldest) processedMessageIds.delete(oldest)
  }
}

function claimMessageId(messageId: string): boolean {
  const nowMs = Date.now()
  const existingExpiry = processedMessageIds.get(messageId)
  if (existingExpiry && existingExpiry > nowMs) {
    return false
  }
  pruneProcessedIds(nowMs)
  processedMessageIds.set(messageId, nowMs + DEDUP_TTL_MS)
  return true
}

function releaseMessageId(messageId: string) {
  processedMessageIds.delete(messageId)
}

function trimHistory(
  history: WhatsAppChatMessage[],
  maxMessages: number
): WhatsAppChatMessage[] {
  if (maxMessages <= 0) return []
  return history.slice(-maxMessages)
}

async function processSingleIncomingMessage<
  TTenant extends WhatsAppTenantBase = WhatsAppTenantBase,
>(
  incoming: IncomingWhatsAppTextMessage,
  adapter: WhatsAppAgentAdapter<TTenant>,
  options: WhatsAppOrchestratorOptions
): Promise<WhatsAppHandleResult> {
  const deduplicate = options.deduplicateMessages !== false
  if (deduplicate && !claimMessageId(incoming.messageId)) {
    return {
      handled: false,
      reason: 'duplicate',
      customerPhone: incoming.from,
    }
  }

  let tenantId: string | undefined
  let quotaConsumed = false

  try {
    const tenant = await adapter.resolveTenant(incoming.phoneNumberId)
    if (!tenant) {
      if (deduplicate) releaseMessageId(incoming.messageId)
      return {
        handled: false,
        reason: 'unknown_tenant',
        customerPhone: incoming.from,
      }
    }

    tenantId = tenant.tenantId

    const conversation = await adapter.getConversation(
      tenant.tenantId,
      incoming.from
    )

    if (!conversation.botActive) {
      return {
        handled: false,
        reason: 'bot_paused',
        tenantId: tenant.tenantId,
        customerPhone: incoming.from,
      }
    }

    if (adapter.consumeQuota) {
      const allowed = await adapter.consumeQuota(tenant.tenantId)
      if (!allowed) {
        const quotaMessage = options.quotaExceededMessage?.trim()
        if (quotaMessage) {
          await sendWhatsAppText({
            phoneNumberId: tenant.phoneNumberId,
            accessToken: tenant.accessToken,
            to: incoming.from,
            body: quotaMessage,
            graphVersion: options.graphVersion,
            fetchImpl: options.fetchImpl,
          }).catch(() => undefined)
        }

        return {
          handled: false,
          reason: 'quota_exceeded',
          tenantId: tenant.tenantId,
          customerPhone: incoming.from,
        }
      }
      quotaConsumed = true
    }

    const maxHistory = Math.max(
      0,
      options.maxHistoryMessages ?? DEFAULT_MAX_HISTORY
    )
    const recentHistory = trimHistory(conversation.history, maxHistory)

    const generated = await adapter.generateReply({
      tenant,
      message: incoming,
      history: recentHistory,
    })

    const replyText = generated.reply.trim()
    if (!replyText) {
      throw new Error('Adapter generateReply returned an empty reply.')
    }

    await sendWhatsAppText({
      phoneNumberId: tenant.phoneNumberId,
      accessToken: tenant.accessToken,
      to: incoming.from,
      body: replyText,
      graphVersion: options.graphVersion,
      fetchImpl: options.fetchImpl,
    })

    const shouldHandoff = Boolean(generated.shouldHandoff)
    const nextHistory = trimHistory(
      [
        ...recentHistory,
        { role: 'user', content: incoming.text },
        { role: 'assistant', content: replyText },
      ],
      maxHistory
    )

    await adapter.saveConversation(tenant.tenantId, incoming.from, {
      history: nextHistory,
      botActive: !shouldHandoff,
    })

    return {
      handled: true,
      reason: 'replied',
      tenantId: tenant.tenantId,
      customerPhone: incoming.from,
      shouldHandoff,
    }
  } catch (err) {
    if (deduplicate) releaseMessageId(incoming.messageId)
    if (quotaConsumed && tenantId && adapter.refundQuota) {
      await adapter.refundQuota(tenantId).catch(() => undefined)
    }

    return {
      handled: false,
      reason: 'error',
      tenantId,
      customerPhone: incoming.from,
      error: err instanceof Error ? err.message : 'Unknown WhatsApp error',
    }
  }
}

/**
 * Orquesta de extremo a extremo todos los mensajes entrantes de texto en un
 * payload de WhatsApp Cloud API:
 * parseo → resolución de tenant → validación de pausa humana → cuota →
 * generación de respuesta IA → envío por Graph API → persistencia y handoff.
 */
export async function handleIncomingWhatsAppMessage<
  TTenant extends WhatsAppTenantBase = WhatsAppTenantBase,
>(
  payload: unknown,
  adapter: WhatsAppAgentAdapter<TTenant>,
  options: WhatsAppOrchestratorOptions = {}
): Promise<WhatsAppHandleResult> {
  const messages = parseIncomingTextMessages(payload)
  if (messages.length === 0) {
    return { handled: false, reason: 'ignored' }
  }

  const results: WhatsAppHandleResult[] = []
  for (const incoming of messages) {
    const result = await processSingleIncomingMessage(
      incoming,
      adapter,
      options
    )
    results.push(result)
  }

  if (results.length === 1) {
    return results[0]
  }

  const lastHandled = [...results].reverse().find((r) => r.handled)
  if (lastHandled) {
    return lastHandled
  }

  const lastError = [...results].reverse().find((r) => r.reason === 'error')
  if (lastError) {
    return lastError
  }

  return results[results.length - 1] ?? { handled: false, reason: 'ignored' }
}
