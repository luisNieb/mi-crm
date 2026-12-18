import { NextRequest, NextResponse, after } from 'next/server'

import { formatAiErrorMessage } from '@/src/lib/ai-errors'
import {
  hydrateRecommendedProducts,
  resolveStoreAssistantContext,
} from '@/src/modules/catalog-ai/catalog-ai.context'
import {
  checkPublicChatIpRateLimit,
  consumeStoreAssistantQuota,
  getClientIpFromHeaders,
  refundStoreAssistantQuota,
} from '@/src/modules/catalog-ai/catalog-ai.rate-limit'
import { CatalogChatRequestSchema } from '@/src/modules/catalog-ai/catalog-ai.schema'
import {
  buildStoreWhatsAppFallbackUrl,
  generateCatalogChatReply,
} from '@/src/modules/catalog-ai/catalog-ai.service'
import { recordUnresolvedAssistantQuery } from '@/src/modules/catalog-ai/catalog-ai.analytics'

export async function POST(req: NextRequest) {
  let consumedStoreId: string | null = null
  let fallbackWhatsappUrl: string | null = null

  try {
    let rawBody: unknown
    try {
      rawBody = await req.json()
    } catch {
      return NextResponse.json(
        { error: 'Solicitud inválida.' },
        { status: 400 }
      )
    }

    const parsed = CatalogChatRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Consulta inválida.' },
        { status: 400 }
      )
    }

    const { storeSlug, message, history } = parsed.data

    const clientIp = getClientIpFromHeaders(req.headers)
    const ipLimit = checkPublicChatIpRateLimit(clientIp, storeSlug)
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error:
            'Has enviado varias consultas seguidas. Espera unos segundos e intenta de nuevo.',
        },
        {
          status: 429,
          headers: ipLimit.retryAfterSeconds
            ? { 'Retry-After': String(ipLimit.retryAfterSeconds) }
            : undefined,
        }
      )
    }

    const context = await resolveStoreAssistantContext({
      storeSlug,
      userMessage: message,
      history,
    })

    if (!context) {
      return NextResponse.json(
        { error: 'Tienda no encontrada.' },
        { status: 404 }
      )
    }

    if (!context.isOperational) {
      return NextResponse.json(
        { error: 'Esta tienda no está disponible en este momento.' },
        { status: 403 }
      )
    }

    if (!context.isPro || !context.assistantEnabled) {
      return NextResponse.json(
        { error: 'El asistente no está habilitado en este catálogo.' },
        { status: 403 }
      )
    }

    fallbackWhatsappUrl = buildStoreWhatsAppFallbackUrl({
      whatsappEnabled: context.whatsappEnabled,
      whatsappNumber: context.whatsappNumber,
      storeName: context.storeName,
      userMessage: message,
    })

    const quota = await consumeStoreAssistantQuota(context.storeId)
    if (!quota.ok) {
      if (quota.reason === 'disabled') {
        return NextResponse.json(
          { error: 'El asistente no está habilitado en este catálogo.' },
          { status: 403 }
        )
      }

      return NextResponse.json(
        {
          error: fallbackWhatsappUrl
            ? 'El asistente automático alcanzó su límite mensual. Escríbenos directo por WhatsApp para atenderte.'
            : 'El asistente automático alcanzó su límite mensual de consultas.',
          whatsappUrl: fallbackWhatsappUrl,
          suggestWhatsapp: Boolean(fallbackWhatsappUrl),
        },
        { status: 429 }
      )
    }

    consumedStoreId = context.storeId

    const result = await generateCatalogChatReply({
      context,
      userMessage: message,
      history,
    })

    if (result.suggestWhatsapp) {
      after(() =>
        recordUnresolvedAssistantQuery({
          storeId: context.storeId,
          channel: 'web',
          queryText: message,
        })
      )
    }

    const recommendedProducts = await hydrateRecommendedProducts({
      storeId: context.storeId,
      storeSlug: context.storeSlug,
      trackStock: context.trackStock,
      productIds: result.recommendedProductIds,
    })

    return NextResponse.json({
      reply: result.reply,
      whatsappUrl: result.whatsappUrl,
      suggestWhatsapp: result.suggestWhatsapp,
      recommendedProducts,
    })
  } catch (error) {
    if (consumedStoreId) {
      await refundStoreAssistantQuota(consumedStoreId)
    }

    return NextResponse.json(
      {
        error: formatAiErrorMessage(error),
        whatsappUrl: fallbackWhatsappUrl,
        suggestWhatsapp: Boolean(fallbackWhatsappUrl),
      },
      { status: 500 }
    )
  }
}
