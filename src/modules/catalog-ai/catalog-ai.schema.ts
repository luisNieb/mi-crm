import { z } from 'zod'
import {
  ASSISTANT_MESSAGE_ADDON_PACKS,
  isAllowedAssistantAddonPack,
} from './catalog-ai.addon-packs'
import {
  MAX_QUICK_REPLY_CHIP_LENGTH,
  MAX_QUICK_REPLY_CHIPS,
  normalizeQuickReplyChips,
} from './catalog-ai.quick-replies'

export const CATALOG_CHAT_MAX_MESSAGE_LENGTH = 400
export const CATALOG_CHAT_MAX_HISTORY = 6
export const ASSISTANT_WELCOME_MAX_LENGTH = 200
export const ASSISTANT_INSTRUCTIONS_MAX_LENGTH = 1500

export const CatalogChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z
    .string()
    .trim()
    .min(1)
    .max(CATALOG_CHAT_MAX_MESSAGE_LENGTH),
})

export const CatalogChatRequestSchema = z.object({
  storeSlug: z
    .string()
    .trim()
    .min(1, 'Tienda no válida.')
    .max(100, 'Tienda no válida.'),
  message: z
    .string()
    .trim()
    .min(1, 'Escribe tu pregunta para el asistente.')
    .max(
      CATALOG_CHAT_MAX_MESSAGE_LENGTH,
      `Tu mensaje es demasiado largo (máximo ${CATALOG_CHAT_MAX_MESSAGE_LENGTH} caracteres).`
    ),
  history: z
    .array(CatalogChatMessageSchema)
    .max(CATALOG_CHAT_MAX_HISTORY)
    .optional()
    .default([]),
})

export type CatalogChatRequestInput = z.input<typeof CatalogChatRequestSchema>

const optionalNormalizedText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} supera el máximo de ${max} caracteres.`)
    .optional()
    .nullable()
    .transform((value) => {
      const trimmed = value?.trim()
      return trimmed ? trimmed : null
    })

export const QuickReplyChipSchema = z
  .string()
  .trim()
  .max(
    MAX_QUICK_REPLY_CHIP_LENGTH,
    `Cada pregunta rápida puede tener máximo ${MAX_QUICK_REPLY_CHIP_LENGTH} caracteres.`
  )

export const QuickReplyChipsSchema = z
  .array(QuickReplyChipSchema)
  .max(
    MAX_QUICK_REPLY_CHIPS,
    `Puedes configurar máximo ${MAX_QUICK_REPLY_CHIPS} preguntas rápidas.`
  )
  .optional()
  .nullable()
  .transform((chips) => normalizeQuickReplyChips(chips))

export const UpdateCatalogAssistantSettingsSchema = z.object({
  enabled: z.boolean(),
  welcomeMessage: optionalNormalizedText(
    ASSISTANT_WELCOME_MAX_LENGTH,
    'El mensaje de bienvenida'
  ),
  customInstructions: optionalNormalizedText(
    ASSISTANT_INSTRUCTIONS_MAX_LENGTH,
    'Las instrucciones y políticas'
  ),
  quickReplyChips: QuickReplyChipsSchema,
  whatsappAccessToken: z
    .string()
    .trim()
    .max(500, 'El token de WhatsApp supera el máximo permitido.')
    .optional()
    .nullable()
    .transform((value) => {
      if (value === undefined) return undefined
      const trimmed = value?.trim()
      return trimmed ? trimmed : null
    }),
})

export type UpdateCatalogAssistantSettingsInput = z.input<
  typeof UpdateCatalogAssistantSettingsSchema
>

export const AddAssistantMessagesSchema = z.object({
  storeId: z.string().trim().min(1, 'Tienda inválida.'),
  messagesToAdd: z
    .number({ error: 'Paquete de mensajes inválido.' })
    .int('El paquete debe ser un número entero.')
    .positive('El paquete debe ser mayor a 0.')
    .refine(isAllowedAssistantAddonPack, {
      message: `Paquete no permitido. Opciones válidas: ${ASSISTANT_MESSAGE_ADDON_PACKS.join(', ')}.`,
    }),
})

export type AddAssistantMessagesInput = z.input<
  typeof AddAssistantMessagesSchema
>

export const ReactivateWhatsappBotSchema = z.object({
  conversationId: z.string().trim().min(1, 'Conversación inválida.'),
})

export type ReactivateWhatsappBotInput = z.input<
  typeof ReactivateWhatsappBotSchema
>
