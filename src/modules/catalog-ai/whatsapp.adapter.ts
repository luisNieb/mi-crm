import { prisma } from '@/src/lib/prisma'
import {
  evaluateTrialState,
  isStorePro,
} from '@/src/modules/subsbriptions/subscription'
import type {
  WhatsAppAgentAdapter,
  WhatsAppChatMessage,
  WhatsAppConversationState,
  WhatsAppTenantBase,
} from '@/src/modules/whatsapp-ai'
import { resolveStoreAssistantContext } from './catalog-ai.context'
import {
  consumeStoreAssistantQuota,
  refundStoreAssistantQuota,
} from './catalog-ai.rate-limit'
import { generateCatalogChatReply } from './catalog-ai.service'

export interface VitriniaWhatsAppTenant extends WhatsAppTenantBase {
  storeSlug: string
  storeName: string
}

const MAX_WHATSAPP_HISTORY_MESSAGES = 6

function parseStoredHistory(rawJson: string): WhatsAppChatMessage[] {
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

export const vitriniaWhatsAppAdapter: WhatsAppAgentAdapter<VitriniaWhatsAppTenant> =
  {
    async resolveTenant(phoneNumberId: string) {
      const normalizedId = phoneNumberId.trim()
      if (!normalizedId) return null

      const config = await prisma.storeAssistantConfig.findUnique({
        where: { whatsappPhoneNumberId: normalizedId },
        select: {
          whatsappBotEnabled: true,
          whatsappPhoneNumberId: true,
          whatsappAccessToken: true,
          store: {
            select: {
              id: true,
              slug: true,
              name: true,
              status: true,
              plan: true,
              trialEndsAt: true,
              createdAt: true,
            },
          },
        },
      })

      if (!config || !config.whatsappBotEnabled) return null

      const accessToken = config.whatsappAccessToken?.trim()
      const resolvedPhoneId = config.whatsappPhoneNumberId?.trim()
      if (!accessToken || !resolvedPhoneId) return null

      if (!isStorePro(config.store.plan)) return null

      const access = evaluateTrialState(
        config.store.status,
        config.store.trialEndsAt,
        config.store.createdAt
      )
      if (
        config.store.status === 'SUSPENDED' ||
        access.status === 'SUSPENDED'
      ) {
        return null
      }

      return {
        tenantId: config.store.id,
        storeSlug: config.store.slug,
        storeName: config.store.name,
        phoneNumberId: resolvedPhoneId,
        accessToken,
      }
    },

    async getConversation(
      tenantId: string,
      customerPhone: string
    ): Promise<WhatsAppConversationState> {
      const existing = await prisma.whatsappConversation.findUnique({
        where: {
          storeId_customerPhone: {
            storeId: tenantId,
            customerPhone,
          },
        },
        select: {
          botActive: true,
          historyJson: true,
        },
      })

      if (!existing) {
        return { botActive: true, history: [] }
      }

      return {
        botActive: existing.botActive,
        history: parseStoredHistory(existing.historyJson),
      }
    },

    async saveConversation(
      tenantId: string,
      customerPhone: string,
      data: WhatsAppConversationState
    ): Promise<void> {
      const historyJson = JSON.stringify(
        data.history.slice(-MAX_WHATSAPP_HISTORY_MESSAGES)
      )
      const now = new Date()

      await prisma.whatsappConversation.upsert({
        where: {
          storeId_customerPhone: {
            storeId: tenantId,
            customerPhone,
          },
        },
        create: {
          storeId: tenantId,
          customerPhone,
          botActive: data.botActive,
          historyJson,
          lastMessageAt: now,
        },
        update: {
          botActive: data.botActive,
          historyJson,
          lastMessageAt: now,
        },
      })
    },

    async consumeQuota(tenantId: string): Promise<boolean> {
      const result = await consumeStoreAssistantQuota(tenantId, 'whatsapp')
      return result.ok
    },

    async refundQuota(tenantId: string): Promise<void> {
      await refundStoreAssistantQuota(tenantId)
    },

    async generateReply({ tenant, message, history }) {
      const context = await resolveStoreAssistantContext({
        storeSlug: tenant.storeSlug,
        userMessage: message.text,
        history,
      })

      if (!context || !context.isOperational || !context.isPro) {
        throw new Error('Store context is unavailable for WhatsApp assistant.')
      }

      const result = await generateCatalogChatReply({
        context,
        userMessage: message.text,
        history,
        channel: 'whatsapp',
        customerName: message.contactName,
      })

      return {
        reply: result.reply,
        shouldHandoff: result.suggestWhatsapp,
      }
    },
  }
