export type CatalogChatRole = 'user' | 'assistant'

export interface CatalogChatMessage {
  role: CatalogChatRole
  content: string
}

export interface PublicCatalogAssistantConfig {
  enabled: boolean
  welcomeMessage: string | null
  quickReplyChips: string[]
}

export interface StoreAssistantSettings {
  isPro: boolean
  enabled: boolean
  welcomeMessage: string
  customInstructions: string
  quickReplyChips: string[]
  monthlyMessageLimit: number
  monthlyMessagesUsed: number
  usageResetAt: string
}

export type UpdateCatalogAssistantSettingsResult =
  | { success: true; settings: StoreAssistantSettings }
  | { error: string }

export interface RecommendedCatalogProduct {
  id: string
  name: string
  price: number
  imageUrl: string | null
  slug: string
  retailPrice: number
  wholesalePrice: number
  defaultColor: string
  defaultSize: string
  variantPriceOverride: number | null
  maxStock?: number
  hasAvailableVariants: boolean
  hasAddons: boolean
}

export interface CatalogChatApiResponse {
  reply: string
  whatsappUrl: string | null
  suggestWhatsapp: boolean
  recommendedProducts?: RecommendedCatalogProduct[]
}

export interface UnresolvedAssistantQueryItem {
  id: string
  channel: 'web' | 'whatsapp'
  queryText: string
  createdAt: string
  count: number
}

export interface PausedWhatsappConversationMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface PausedWhatsappConversationItem {
  id: string
  customerPhone: string
  botActive: boolean
  updatedAt: string
  lastMessageAt: string
  messages: PausedWhatsappConversationMessage[]
}

export type ReactivateWhatsappBotResult =
  | { success: true; conversationId: string }
  | { error: string }
