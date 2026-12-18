import type { BusinessType, StorePlan, SubscriptionStatus, WholesaleRuleType } from '@/src/generated/prisma'
import { getBusinessPreset } from '@/src/config/business-presets'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { getMexicoMonthStart } from '@/src/lib/date-mx'
import { getEffectiveBasePrice, normalizePriceOverride } from '@/src/lib/pricing'
import { prisma } from '@/src/lib/prisma'
import { resolvePriceLabels } from '@/src/lib/store-labels'
import {
  BUSINESS_HOURS_DAY_NAMES,
  evaluateStoreSchedule,
  parseWeeklyBusinessHours,
} from '@/src/modules/storefront/business-hours'
import {
  PRO_ASSISTANT_MONTHLY_LIMIT,
  evaluateTrialState,
  isStorePro,
} from '@/src/modules/subsbriptions/subscription'
import type { ColorVariant, SizeVariant } from '@/src/types/catalog'
import { normalizeQuickReplyChips } from './catalog-ai.quick-replies'
import {
  formatActiveCouponsSummary,
  formatLoyaltyProgramSummary,
  type AssistantCouponCandidate,
} from './catalog-ai.promotions'
import type {
  CatalogChatMessage,
  RecommendedCatalogProduct,
  StoreAssistantSettings,
} from './catalog-ai.types'

const CONTEXT_CACHE_TTL_MS = 60_000
const MAX_CACHE_ENTRIES = 500
const LARGE_CATALOG_THRESHOLD = 60
const LARGE_CATALOG_CONTEXT_LIMIT = 55

const SPANISH_STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'en',
  'con', 'sin', 'por', 'para', 'que', 'cual', 'cuales', 'como', 'cuanto',
  'cuesta', 'vale', 'precio', 'precios', 'tienen', 'tienes', 'hay', 'hola',
  'buenos', 'dias', 'tardes', 'noches', 'gracias', 'porfa', 'favor', 'me',
  'puedes', 'decir', 'sobre', 'del', 'al', 'es', 'son', 'esta', 'estan',
  'busco', 'quiero', 'mas', 'menos', 'si', 'no', 'lo', 'su', 'sus', 'mi',
])

interface SerializedCatalogProduct {
  id: string
  name: string
  category: string | null
  description: string | null
  searchIndex: string
  summaryLine: string
}

interface CachedStoreCatalogContext {
  storeId: string
  slug: string
  name: string
  businessType: BusinessType
  status: SubscriptionStatus
  plan: StorePlan
  trialEndsAt: Date | null
  createdAt: Date
  whatsappEnabled: boolean
  whatsappNumber: string | null
  trackStock: boolean
  assistantEnabled: boolean
  customInstructions: string | null
  businessHours: unknown
  acceptOrdersWhenClosed: boolean
  storeMetaHeader: string
  categories: string[]
  coupons: AssistantCouponCandidate[]
  products: SerializedCatalogProduct[]
}

interface CacheEntry {
  expiresAt: number
  data: CachedStoreCatalogContext
}

const catalogContextCache = new Map<string, CacheEntry>()

export interface ResolvedStoreAssistantContext {
  storeId: string
  storeName: string
  storeSlug: string
  businessType: BusinessType
  whatsappEnabled: boolean
  whatsappNumber: string | null
  trackStock: boolean
  isPro: boolean
  isOperational: boolean
  assistantEnabled: boolean
  customInstructions: string | null
  catalogText: string
}

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatMoney(amount: number): string {
  return `$${amount.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

function sanitizePromptData(value: string | null | undefined, maxLength: number): string {
  if (!value) return ''
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<\/?(CATALOGO_Y_TIENDA|POLITICAS_DEL_DUENO|SYSTEM|INSTRUCTIONS)[^>]*>/gi, '')
    .trim()
    .slice(0, maxLength)
}

function formatVariantAvailability(
  variants: ColorVariant[],
  storeTrackStock: boolean,
  productTrackStock: boolean,
  retailPrice: number
): string {
  if (variants.length === 0) return 'Único'

  const effectiveTrackStock = storeTrackStock && productTrackStock

  const parts = variants.map((variant) => {
    const sizeLabels = variant.sizes.map((size) => {
      const hasStockCount =
        effectiveTrackStock && typeof size.stock === 'number'
      const isSoldOut =
        productTrackStock &&
        (!size.available || (hasStockCount && (size.stock ?? 0) <= 0))

      const priceOverride =
        typeof size.priceOverride === 'number' && size.priceOverride > 0
          ? getEffectiveBasePrice(retailPrice, size.priceOverride)
          : null
      const priceNote =
        priceOverride !== null && priceOverride !== retailPrice
          ? ` ${formatMoney(priceOverride)}`
          : ''

      if (isSoldOut) {
        return `${size.size}${priceNote}[Agotado]`
      }
      if (hasStockCount) {
        return `${size.size}${priceNote}[${Math.max(0, size.stock ?? 0)} disp]`
      }
      return `${size.size}${priceNote}`
    })

    return `${variant.color} (${sizeLabels.join(', ')})`
  })

  return parts.join('; ')
}

function buildWholesaleSummary(params: {
  businessType: BusinessType
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount: number | null
  wholesalePriceLabel: string
}): string {
  const unitPlural = params.businessType === 'FOOD' ? 'productos' : 'piezas'

  if (params.wholesaleRuleType === 'MIN_PIECES') {
    return `${params.wholesalePriceLabel}: desde ${params.wholesaleMinPieces} ${unitPlural} surtidas.`
  }
  if (params.wholesaleRuleType === 'PER_MODEL') {
    return `${params.wholesalePriceLabel}: desde ${params.wholesaleMinPieces} ${unitPlural} del mismo modelo.`
  }
  return `${params.wholesalePriceLabel}: compras desde ${formatMoney(params.wholesaleMinAmount ?? 0)} MXN.`
}

function buildWeeklyHoursSummary(
  businessHours: unknown,
  acceptOrdersWhenClosed: boolean
): string {
  const scheduleStatus = evaluateStoreSchedule(
    businessHours,
    acceptOrdersWhenClosed
  )
  const weekly = parseWeeklyBusinessHours(businessHours)

  if (!weekly) {
    return 'Horario: Abierto / disponible todos los días (sin restricción de horario configurada).'
  }

  const orderedKeys = ['1', '2', '3', '4', '5', '6', '0'] as const
  const daysText = orderedKeys
    .map((key) => {
      const day = weekly[key]
      const name = BUSINESS_HOURS_DAY_NAMES[key]
      return day.enabled ? `${name}: ${day.open}-${day.close}` : `${name}: Cerrado`
    })
    .join(' | ')

  const currentStatus = scheduleStatus.statusLabel ?? (scheduleStatus.isOpen ? 'Abierto ahora' : 'Cerrado')
  const closedOrdering = scheduleStatus.isOpen
    ? ''
    : acceptOrdersWhenClosed
      ? ' (Acepta pedidos programados aunque esté cerrado)'
      : ' (No recibe pedidos en línea mientras está cerrado)'

  return `Estado actual (hora México): ${currentStatus}${closedOrdering}. Horario semanal: ${daysText}.`
}

function buildStoreMetaHeader(store: {
  name: string
  businessType: BusinessType
  tagline: string | null
  announcementText: string | null
  address: string | null
  shippingInfo: string | null
  hasDelivery: boolean
  deliveryFee: number
  hasTables: boolean
  trackStock: boolean
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount: number | null
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  whatsappEnabled: boolean
  whatsappNumber: string | null
  instagramUrl: string | null
  facebookUrl: string | null
  tiktokUrl: string | null
  loyaltyEnabled: boolean
  loyaltyType: string
  loyaltyTarget: number
  loyaltyRewardDescription: string | null
  loyaltyRewardDiscount: number
}): string {
  const preset = getBusinessPreset(store.businessType)
  const priceLabels = resolvePriceLabels(store)
  const opt1 = store.option1Label?.trim() || preset.option1Label
  const opt2 = store.option2Label?.trim() || preset.option2Label

  const deliveryText = store.hasDelivery
    ? store.deliveryFee > 0
      ? `Envío a domicilio disponible (costo base ${formatMoney(store.deliveryFee)} MXN) y recolección en tienda.`
      : 'Envío a domicilio disponible sin costo base indicado (y recolección en tienda).'
    : 'Solo recolección en tienda (envío a domicilio no habilitado en checkout).'

  const loyaltyText = formatLoyaltyProgramSummary({
    loyaltyEnabled: store.loyaltyEnabled,
    loyaltyType: store.loyaltyType,
    loyaltyTarget: store.loyaltyTarget,
    loyaltyRewardDescription: store.loyaltyRewardDescription,
    loyaltyRewardDiscount: store.loyaltyRewardDiscount,
  })

  const socialLinks = [
    store.instagramUrl ? `Instagram: ${store.instagramUrl}` : null,
    store.facebookUrl ? `Facebook: ${store.facebookUrl}` : null,
    store.tiktokUrl ? `TikTok: ${store.tiktokUrl}` : null,
  ]
    .filter(Boolean)
    .join(' | ')

  return [
    `Tienda: ${store.name} (${preset.label})`,
    store.tagline ? `Descripción: ${sanitizePromptData(store.tagline, 140)}` : null,
    store.announcementText
      ? `Aviso destacado: ${sanitizePromptData(store.announcementText, 120)}`
      : null,
    store.address ? `Dirección: ${sanitizePromptData(store.address, 220)}` : null,
    store.shippingInfo
      ? `Información de envíos/entregas: ${sanitizePromptData(store.shippingInfo, 320)}`
      : null,
    deliveryText,
    store.hasTables ? 'Cuenta con servicio en mesas.' : null,
    `Control de stock estricto: ${store.trackStock ? 'Sí' : 'No (disponibilidad por variante)'}.`,
    `Etiquetas de opciones: ${opt1} / ${opt2}. Precios: ${priceLabels.retailPriceLabel} y ${priceLabels.wholesalePriceLabel}.`,
    buildWholesaleSummary({
      businessType: store.businessType,
      wholesaleRuleType: store.wholesaleRuleType,
      wholesaleMinPieces: store.wholesaleMinPieces,
      wholesaleMinAmount: store.wholesaleMinAmount,
      wholesalePriceLabel: priceLabels.wholesalePriceLabel,
    }),
    loyaltyText,
    store.whatsappEnabled && store.whatsappNumber
      ? 'Atención por WhatsApp disponible desde el catálogo.'
      : 'WhatsApp directo no habilitado.',
    socialLinks ? `Redes: ${socialLinks}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}

function selectRelevantProducts(
  products: SerializedCatalogProduct[],
  queryText: string
): { selected: SerializedCatalogProduct[]; truncated: boolean } {
  if (products.length <= LARGE_CATALOG_THRESHOLD) {
    return { selected: products, truncated: false }
  }

  const tokens = Array.from(
    new Set(
      normalizeSearchText(queryText)
        .split(' ')
        .filter((token) => token.length >= 2 && !SPANISH_STOPWORDS.has(token))
    )
  )

  if (tokens.length === 0) {
    return {
      selected: products.slice(0, LARGE_CATALOG_CONTEXT_LIMIT),
      truncated: true,
    }
  }

  const scored = products.map((product, index) => {
    let score = 0
    for (const token of tokens) {
      if (product.searchIndex.includes(token)) {
        score += 1
      }
      if (normalizeSearchText(product.name).includes(token)) {
        score += 2
      }
      if (product.category && normalizeSearchText(product.category).includes(token)) {
        score += 1
      }
    }
    return { product, score, index }
  })

  scored.sort((a, b) => b.score - a.score || a.index - b.index)

  return {
    selected: scored.slice(0, LARGE_CATALOG_CONTEXT_LIMIT).map((entry) => entry.product),
    truncated: true,
  }
}

function pruneExpiredCache(nowMs: number) {
  if (catalogContextCache.size <= MAX_CACHE_ENTRIES) return
  for (const [key, entry] of catalogContextCache.entries()) {
    if (entry.expiresAt <= nowMs) {
      catalogContextCache.delete(key)
    }
  }
  if (catalogContextCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = catalogContextCache.keys().next().value
    if (oldestKey) catalogContextCache.delete(oldestKey)
  }
}

/** Invalida el caché de contexto de una tienda tras actualizar sus ajustes. */
export function invalidateCatalogAiContextCache(storeId: string): void {
  for (const [slug, entry] of catalogContextCache.entries()) {
    if (entry.data.storeId === storeId) {
      catalogContextCache.delete(slug)
    }
  }
}

async function fetchStoreCatalogContext(
  storeSlug: string
): Promise<CachedStoreCatalogContext | null> {
  const nowMs = Date.now()
  const cached = catalogContextCache.get(storeSlug)
  if (cached && cached.expiresAt > nowMs) {
    return cached.data
  }

  const store = await prisma.store.findUnique({
    where: { slug: storeSlug },
    select: {
      id: true,
      slug: true,
      name: true,
      businessType: true,
      status: true,
      plan: true,
      trialEndsAt: true,
      createdAt: true,
      tagline: true,
      announcementText: true,
      address: true,
      shippingInfo: true,
      whatsappEnabled: true,
      whatsappNumber: true,
      instagramUrl: true,
      facebookUrl: true,
      tiktokUrl: true,
      hasDelivery: true,
      deliveryFee: true,
      hasTables: true,
      trackStock: true,
      businessHours: true,
      acceptOrdersWhenClosed: true,
      wholesaleRuleType: true,
      wholesaleMinPieces: true,
      wholesaleMinAmount: true,
      option1Label: true,
      option2Label: true,
      retailPriceLabel: true,
      wholesalePriceLabel: true,
      loyaltyEnabled: true,
      loyaltyType: true,
      loyaltyTarget: true,
      loyaltyRewardDescription: true,
      loyaltyRewardDiscount: true,
      assistantConfig: {
        select: {
          enabled: true,
          customInstructions: true,
        },
      },
      categories: {
        orderBy: { sortOrder: 'asc' },
        select: { name: true },
      },
      coupons: {
        where: { active: true },
        orderBy: { createdAt: 'desc' },
        select: {
          code: true,
          discountType: true,
          value: true,
          minOrderAmount: true,
          expiresAt: true,
          maxUses: true,
          usedCount: true,
          active: true,
        },
      },
      products: {
        where: { isActive: true, isInternalSupply: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          name: true,
          description: true,
          category: true,
          retailPrice: true,
          wholesalePrice: true,
          trackStock: true,
          variants: true,
          addons: {
            where: { isAvailable: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: { name: true, price: true },
          },
        },
      },
    },
  })

  if (!store) return null

  const priceLabels = resolvePriceLabels(store)
  const serializedProducts: SerializedCatalogProduct[] = store.products.map(
    (product) => {
      const retail = Number(product.retailPrice)
      const wholesale = Number(product.wholesalePrice)
      const variants = normalizeStoredVariants(product.variants)
      const variantText = formatVariantAvailability(
        variants,
        store.trackStock,
        product.trackStock,
        retail
      )
      const addonsText =
        product.addons.length > 0
          ? product.addons
              .map((addon) => `${addon.name} (+${formatMoney(Number(addon.price))})`)
              .join(', ')
          : ''

      const showWholesale = wholesale > 0 && wholesale !== retail
      const priceText = showWholesale
        ? `${priceLabels.retailPriceLabel}: ${formatMoney(retail)} | ${priceLabels.wholesalePriceLabel}: ${formatMoney(wholesale)}`
        : `${priceLabels.retailPriceLabel}: ${formatMoney(retail)}`

      const cleanDesc = sanitizePromptData(product.description, 160)
      const categoryLabel = product.category?.trim() || null

      const summaryLine = [
        `- [id:${product.id}] ${product.name}`,
        categoryLabel ? `Cat: ${categoryLabel}` : null,
        priceText,
        `Opciones: ${variantText}`,
        addonsText ? `Extras: ${addonsText}` : null,
        cleanDesc ? `Desc: ${cleanDesc}` : null,
      ]
        .filter(Boolean)
        .join(' | ')

      const searchIndex = normalizeSearchText(
        [
          product.name,
          categoryLabel ?? '',
          cleanDesc,
          variantText,
          addonsText,
        ].join(' ')
      )

      return {
        id: product.id,
        name: product.name,
        category: categoryLabel,
        description: cleanDesc || null,
        searchIndex,
        summaryLine,
      }
    }
  )

  const categoryNames = Array.from(
    new Set([
      ...store.categories.map((cat) => cat.name.trim()).filter(Boolean),
      ...serializedProducts
        .map((product) => product.category)
        .filter((cat): cat is string => Boolean(cat)),
    ])
  )

  const contextData: CachedStoreCatalogContext = {
    storeId: store.id,
    slug: store.slug,
    name: store.name,
    businessType: store.businessType,
    status: store.status,
    plan: store.plan,
    trialEndsAt: store.trialEndsAt,
    createdAt: store.createdAt,
    whatsappEnabled: store.whatsappEnabled,
    whatsappNumber: store.whatsappNumber,
    trackStock: store.trackStock,
    assistantEnabled: Boolean(store.assistantConfig?.enabled),
    customInstructions: store.assistantConfig?.customInstructions ?? null,
    businessHours: store.businessHours,
    acceptOrdersWhenClosed: store.acceptOrdersWhenClosed,
    storeMetaHeader: buildStoreMetaHeader({
      name: store.name,
      businessType: store.businessType,
      tagline: store.tagline,
      announcementText: store.announcementText,
      address: store.address,
      shippingInfo: store.shippingInfo,
      hasDelivery: store.hasDelivery,
      deliveryFee: store.deliveryFee,
      hasTables: store.hasTables,
      trackStock: store.trackStock,
      wholesaleRuleType: store.wholesaleRuleType,
      wholesaleMinPieces: store.wholesaleMinPieces,
      wholesaleMinAmount: store.wholesaleMinAmount
        ? Number(store.wholesaleMinAmount)
        : null,
      option1Label: store.option1Label,
      option2Label: store.option2Label,
      retailPriceLabel: store.retailPriceLabel,
      wholesalePriceLabel: store.wholesalePriceLabel,
      whatsappEnabled: store.whatsappEnabled,
      whatsappNumber: store.whatsappNumber,
      instagramUrl: store.instagramUrl,
      facebookUrl: store.facebookUrl,
      tiktokUrl: store.tiktokUrl,
      loyaltyEnabled: store.loyaltyEnabled,
      loyaltyType: store.loyaltyType,
      loyaltyTarget: store.loyaltyTarget,
      loyaltyRewardDescription: store.loyaltyRewardDescription,
      loyaltyRewardDiscount: store.loyaltyRewardDiscount,
    }),
    categories: categoryNames,
    coupons: store.coupons,
    products: serializedProducts,
  }

  pruneExpiredCache(nowMs)
  catalogContextCache.set(storeSlug, {
    expiresAt: nowMs + CONTEXT_CACHE_TTL_MS,
    data: contextData,
  })

  return contextData
}

/**
 * Resuelve el contexto público saneado de una tienda para el chatbot del catálogo,
 * validando estado operativo, plan PRO y estado activo del asistente.
 */
export async function resolveStoreAssistantContext(params: {
  storeSlug: string
  userMessage: string
  history: CatalogChatMessage[]
}): Promise<ResolvedStoreAssistantContext | null> {
  const data = await fetchStoreCatalogContext(params.storeSlug)
  if (!data) return null

  const access = evaluateTrialState(
    data.status,
    data.trialEndsAt,
    data.createdAt
  )
  const isOperational =
    data.status !== 'SUSPENDED' && access.status !== 'SUSPENDED'
  const isPro = isStorePro(data.plan)

  const recentUserText = [
    params.userMessage,
    ...params.history
      .filter((entry) => entry.role === 'user')
      .slice(-2)
      .map((entry) => entry.content),
  ].join(' ')

  const { selected, truncated } = selectRelevantProducts(
    data.products,
    recentUserText
  )

  const hoursSummary = buildWeeklyHoursSummary(
    data.businessHours,
    data.acceptOrdersWhenClosed
  )

  const couponsSummary = formatActiveCouponsSummary(data.coupons, new Date())

  const categoriesLine =
    data.categories.length > 0
      ? `Categorías del catálogo (${data.categories.length}): ${data.categories.join(', ')}.`
      : 'Sin categorías configuradas.'

  const productsBlock =
    selected.length === 0
      ? 'Productos publicados actualmente: Ninguno disponible en este momento.'
      : [
          `Productos publicados (${
            truncated
              ? `mostrando ${selected.length} de ${data.products.length} más relevantes a la consulta`
              : `${selected.length} en total`
          }):`,
          ...selected.map((product) => product.summaryLine),
        ].join('\n')

  const catalogText = [
    data.storeMetaHeader,
    hoursSummary,
    couponsSummary,
    categoriesLine,
    '',
    productsBlock,
  ].join('\n')

  return {
    storeId: data.storeId,
    storeName: data.name,
    storeSlug: data.slug,
    businessType: data.businessType,
    whatsappEnabled: data.whatsappEnabled,
    whatsappNumber: data.whatsappNumber,
    trackStock: data.trackStock,
    isPro,
    isOperational,
    assistantEnabled: data.assistantEnabled,
    customInstructions: data.customInstructions
      ? sanitizePromptData(data.customInstructions, 1500)
      : null,
    catalogText,
  }
}

export function serializeStoreAssistantSettings(params: {
  plan: StorePlan
  config: {
    enabled: boolean
    welcomeMessage: string | null
    customInstructions: string | null
    quickReplyChips?: string[] | null
    monthlyMessageLimit: number
    monthlyMessagesUsed: number
    usageResetAt: Date
  } | null
}): StoreAssistantSettings {
  const monthStart = getMexicoMonthStart()
  const config = params.config
  const effectiveUsed =
    config && config.usageResetAt >= monthStart ? config.monthlyMessagesUsed : 0

  return {
    isPro: isStorePro(params.plan),
    enabled: config?.enabled ?? false,
    welcomeMessage: config?.welcomeMessage ?? '',
    customInstructions: config?.customInstructions ?? '',
    quickReplyChips: normalizeQuickReplyChips(config?.quickReplyChips),
    monthlyMessageLimit:
      config?.monthlyMessageLimit ?? PRO_ASSISTANT_MONTHLY_LIMIT,
    monthlyMessagesUsed: effectiveUsed,
    usageResetAt: (config?.usageResetAt ?? new Date()).toISOString(),
  }
}

/**
 * Valida e hidrata únicamente IDs de productos activos pertenecientes a la
 * tienda actual (excluye insumos internos y campos sensibles).
 */
export async function hydrateRecommendedProducts(params: {
  storeId: string
  storeSlug: string
  trackStock: boolean
  productIds: string[]
}): Promise<RecommendedCatalogProduct[]> {
  const candidateIds = Array.from(
    new Set(params.productIds.map((id) => id.trim()).filter(Boolean))
  ).slice(0, 3)

  if (candidateIds.length === 0) return []

  const products = await prisma.product.findMany({
    where: {
      id: { in: candidateIds },
      storeId: params.storeId,
      isActive: true,
      isInternalSupply: false,
    },
    select: {
      id: true,
      name: true,
      retailPrice: true,
      wholesalePrice: true,
      processedImage: true,
      originalImage: true,
      trackStock: true,
      variants: true,
      addons: {
        where: { isAvailable: true },
        select: { id: true },
        take: 1,
      },
    },
  })

  const byId = new Map(products.map((product) => [product.id, product]))
  const hydrated: RecommendedCatalogProduct[] = []

  for (const id of candidateIds) {
    const product = byId.get(id)
    if (!product) continue

    const retailPrice = Number(product.retailPrice)
    const wholesalePrice = Number(product.wholesalePrice)
    const variants = normalizeStoredVariants(product.variants)
    const productTracksStock = params.trackStock && product.trackStock

    const isSizePurchasable = (size: SizeVariant) => {
      if (!product.trackStock) return true
      if (!size.available) return false
      if (!params.trackStock) return true
      if (typeof size.stock !== 'number') return true
      return size.stock > 0
    }

    const firstAvailableVariant = variants.find((variant) =>
      variant.sizes.some(isSizePurchasable)
    )
    const firstAvailableSize =
      firstAvailableVariant?.sizes.find(isSizePurchasable) ?? null

    const defaultColor =
      firstAvailableVariant?.color || variants[0]?.color || 'Único'
    const defaultSize = firstAvailableSize?.size || 'Única'
    const hasAvailableVariants =
      variants.length === 0 ||
      Boolean(firstAvailableVariant && firstAvailableSize)

    const variantPriceOverride = normalizePriceOverride(
      firstAvailableSize?.priceOverride
    )
    const price = getEffectiveBasePrice(retailPrice, variantPriceOverride)
    const maxStock =
      productTracksStock &&
      firstAvailableSize &&
      typeof firstAvailableSize.stock === 'number'
        ? firstAvailableSize.stock
        : undefined

    hydrated.push({
      id: product.id,
      name: product.name,
      price,
      imageUrl: product.processedImage || product.originalImage || null,
      slug: params.storeSlug,
      retailPrice,
      wholesalePrice,
      defaultColor,
      defaultSize,
      variantPriceOverride,
      maxStock,
      hasAvailableVariants,
      hasAddons: product.addons.length > 0,
    })
  }

  return hydrated
}
