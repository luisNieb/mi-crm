export type CatalogChatRole = 'user' | 'assistant'

export interface CatalogChatMessage {
  role: CatalogChatRole
  content: string
}

export interface PublicCatalogAssistantConfig {
  enabled: boolean
  welcomeMessage: string | null
}

export interface StoreAssistantSettings {
  isPro: boolean
  enabled: boolean
  welcomeMessage: string
  customInstructions: string
  monthlyMessageLimit: number
  monthlyMessagesUsed: number
  usageResetAt: string
}

export type UpdateCatalogAssistantSettingsResult =
  | { success: true; settings: StoreAssistantSettings }
  | { error: string }

export interface CatalogChatApiResponse {
  reply: string
  whatsappUrl: string | null
  suggestWhatsapp: boolean
}
