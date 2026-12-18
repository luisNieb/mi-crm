import { after } from 'next/server'

import { decryptSecret } from '@/src/lib/crypto-secret'
import { prisma } from '@/src/lib/prisma'
import {
  evaluateTrialState,
  isStorePro,
} from '@/src/modules/subsbriptions/subscription'
import type {
  WhatsAppAgentAdapter,
  WhatsAppConversationState,
  WhatsAppTenantBase,
} from '@/src/modules/whatsapp-ai'
import { recordUnresolvedAssistantQuery } from './catalog-ai.analytics'
import { resolveStoreAssistantContext } from './catalog-ai.context'
import { notifyWhatsappHandoff } from './catalog-ai.handoff'
import {
  consumeStoreAssistantQuota,
  refundStoreAssistantQuota,
} from './catalog-ai.rate-limit'
import { generateCatalogChatReply } from './catalog-ai.service'
import {
  MAX_WHATSAPP_HISTORY_MESSAGES,
  parseWhatsappHistoryJson,
} from './whatsapp-history'

export interface VitriniaWhatsAppTenant extends WhatsAppTenantBase {
  storeSlug: string
  storeName: string
}

function scheduleAfterTask(task: () => Promise<void> | void): void {
  try {
    after(task)
  } catch {
    void Promise.resolve().then(task)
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

      const rawToken = config.whatsappAccessToken?.trim()
      const resolvedPhoneId = config.whatsappPhoneNumberId?.trim()
      if (!rawToken || !resolvedPhoneId) return null

      let accessToken: string
      try {
        accessToken = decryptSecret(rawToken).trim()
      } catch (error) {
        console.error(
          '[whatsapp-adapter] Failed to decrypt whatsappAccessToken:',
          error
        )
        return null
      }
      if (!accessToken) return null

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
        history: parseWhatsappHistoryJson(existing.historyJson),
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

      if (!data.botActive) {
        const lastUserMessage = [...data.history]
          .reverse()
          .find((entry) => entry.role === 'user')?.content

        scheduleAfterTask(() =>
          notifyWhatsappHandoff({
            storeId: tenantId,
            customerPhone,
            lastMessage: lastUserMessage,
          })
        )
      }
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

      if (result.suggestWhatsapp) {
        scheduleAfterTask(() =>
          recordUnresolvedAssistantQuery({
            storeId: context.storeId,
            channel: 'whatsapp',
            queryText: message.text,
          })
        )
      }

      return {
        reply: result.reply,
        shouldHandoff: result.suggestWhatsapp,
      }
    },
  }
