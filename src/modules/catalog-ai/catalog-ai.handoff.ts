import { prisma } from '@/src/lib/prisma'
import { sendPushToStore } from '@/src/modules/notifications/push.service'
import type { PausedWhatsappConversationItem } from './catalog-ai.types'
import { buildWhatsappHandoffPushPayload } from './whatsapp-handoff-push'
import { parseWhatsappHistoryJson } from './whatsapp-history'

export const PAUSED_WHATSAPP_CONVERSATIONS_LIMIT = 15

/**
 * Loads the most recent WhatsApp conversations paused by bot handoff
 * (`botActive: false`) for the specified store.
 */
export async function getPausedWhatsappConversations(
  storeId: string
): Promise<PausedWhatsappConversationItem[]> {
  const rows = await prisma.whatsappConversation.findMany({
    where: {
      storeId,
      botActive: false,
    },
    orderBy: { updatedAt: 'desc' },
    take: PAUSED_WHATSAPP_CONVERSATIONS_LIMIT,
    select: {
      id: true,
      customerPhone: true,
      botActive: true,
      historyJson: true,
      lastMessageAt: true,
      updatedAt: true,
    },
  })

  return rows.map((row) => ({
    id: row.id,
    customerPhone: row.customerPhone,
    botActive: row.botActive,
    updatedAt: row.updatedAt.toISOString(),
    lastMessageAt: row.lastMessageAt.toISOString(),
    messages: parseWhatsappHistoryJson(row.historyJson),
  }))
}

/**
 * Fire-and-forget Web Push notification when a WhatsApp conversation
 * transitions to human handoff (`botActive: false`). Never throws.
 */
export async function notifyWhatsappHandoff(params: {
  storeId: string
  customerPhone: string
  lastMessage?: string | null
}): Promise<void> {
  try {
    const payload = buildWhatsappHandoffPushPayload({
      customerPhone: params.customerPhone,
      lastMessage: params.lastMessage,
    })
    await sendPushToStore(params.storeId, payload)
  } catch (error) {
    console.error('[catalog-ai] Failed to send WhatsApp handoff push:', error)
  }
}
