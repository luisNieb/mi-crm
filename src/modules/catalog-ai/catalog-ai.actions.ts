'use server'

import { revalidatePath } from 'next/cache'

import { getCurrentUser } from '@/src/lib/auth'
import { getMexicoMonthStart } from '@/src/lib/date-mx'
import { prisma } from '@/src/lib/prisma'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'
import {
  PRO_ASSISTANT_MONTHLY_LIMIT,
  assertStoreOperational,
  isStorePro,
} from '@/src/modules/subsbriptions/subscription'
import { invalidateCatalogAiContextCache } from './catalog-ai.context'
import { normalizeQuickReplyChips } from './catalog-ai.quick-replies'
import {
  UpdateCatalogAssistantSettingsSchema,
  type UpdateCatalogAssistantSettingsInput,
} from './catalog-ai.schema'
import type { UpdateCatalogAssistantSettingsResult } from './catalog-ai.types'

function actionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }
  return fallback
}

export async function updateCatalogAssistantSettingsAction(
  input: UpdateCatalogAssistantSettingsInput
): Promise<UpdateCatalogAssistantSettingsResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    assertStorePermission(user, 'settings')

    const parsed = UpdateCatalogAssistantSettingsSchema.safeParse(input)
    if (!parsed.success) {
      return {
        error:
          parsed.error.issues[0]?.message ??
          'Revisa la configuración del asistente.',
      }
    }

    const { store } = await assertStoreOperational(user.store.id)

    if (!isStorePro(store.plan)) {
      return {
        error:
          'El Asistente IA en catálogo está disponible únicamente para tiendas en Plan Pro.',
      }
    }

    const data = parsed.data
    const monthStart = getMexicoMonthStart()

    const saved = await prisma.storeAssistantConfig.upsert({
      where: { storeId: store.id },
      create: {
        storeId: store.id,
        enabled: data.enabled,
        welcomeMessage: data.welcomeMessage,
        customInstructions: data.customInstructions,
        quickReplyChips: data.quickReplyChips,
        monthlyMessageLimit: PRO_ASSISTANT_MONTHLY_LIMIT,
      },
      update: {
        enabled: data.enabled,
        welcomeMessage: data.welcomeMessage,
        customInstructions: data.customInstructions,
        quickReplyChips: data.quickReplyChips,
      },
      select: {
        enabled: true,
        welcomeMessage: true,
        customInstructions: true,
        quickReplyChips: true,
        monthlyMessageLimit: true,
        monthlyMessagesUsed: true,
        usageResetAt: true,
      },
    })

    const effectiveUsed =
      saved.usageResetAt >= monthStart ? saved.monthlyMessagesUsed : 0

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/configuracion')
    revalidatePath(`/${store.slug}`)

    return {
      success: true,
      settings: {
        isPro: true,
        enabled: saved.enabled,
        welcomeMessage: saved.welcomeMessage ?? '',
        customInstructions: saved.customInstructions ?? '',
        quickReplyChips: normalizeQuickReplyChips(saved.quickReplyChips),
        monthlyMessageLimit: saved.monthlyMessageLimit,
        monthlyMessagesUsed: effectiveUsed,
        usageResetAt: saved.usageResetAt.toISOString(),
      },
    }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudo guardar la configuración del asistente IA.'
      ),
    }
  }
}
