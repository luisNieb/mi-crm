'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { Check, Eye, MessageCircle, Plus, Send, Sparkles, X } from 'lucide-react'
import type { BusinessType } from '@/src/generated/prisma'
import { trackStoreEventAction } from '@/src/app/actions/store.actions'
import { formatAiErrorMessage } from '@/src/lib/ai-errors'
import {
  getSurfaceThemeClasses,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import type { PublicAddToCart } from '@/src/modules/catalog/product.types'
import { resolveQuickReplyChips } from './catalog-ai.quick-replies'
import {
  CATALOG_CHAT_MAX_HISTORY,
  CATALOG_CHAT_MAX_MESSAGE_LENGTH,
} from './catalog-ai.schema'
import type {
  CatalogChatApiResponse,
  CatalogChatMessage,
  RecommendedCatalogProduct,
} from './catalog-ai.types'

interface WidgetChatEntry extends CatalogChatMessage {
  id: string
  whatsappUrl?: string | null
  suggestWhatsapp?: boolean
  recommendedProducts?: RecommendedCatalogProduct[]
  isError?: boolean
}

interface CatalogChatWidgetProps {
  storeId: string
  storeSlug: string
  storeName: string
  businessType: BusinessType
  welcomeMessage: string | null
  quickReplyChips?: string[]
  primaryColor: string
  surfaceTheme: SurfaceTheme
  whatsappFallbackUrl: string | null
  hasCartItems: boolean
  hidden?: boolean
  onAddToCart?: PublicAddToCart
  onOpenProductDetail?: (product: RecommendedCatalogProduct) => void
}

export function CatalogChatWidget({
  storeId,
  storeSlug,
  storeName,
  businessType: _businessType,
  welcomeMessage,
  quickReplyChips,
  primaryColor,
  surfaceTheme,
  whatsappFallbackUrl,
  hasCartItems,
  hidden = false,
  onAddToCart,
  onOpenProductDetail,
}: CatalogChatWidgetProps) {
  void _businessType
  const theme = getSurfaceThemeClasses(surfaceTheme)
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<WidgetChatEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [addedProductId, setAddedProductId] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const launcherButtonRef = useRef<HTMLButtonElement>(null)
  const wasOpenRef = useRef(false)
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const greetingText = useMemo(
    () =>
      welcomeMessage?.trim() ||
      `¡Hola! Soy el asistente de ${storeName}. Pregúntame por precios, disponibilidad, envíos u horarios.`,
    [welcomeMessage, storeName]
  )

  const resolvedQuickReplyChips = useMemo(
    () => resolveQuickReplyChips(quickReplyChips),
    [quickReplyChips]
  )

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [isOpen, messages, isLoading])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true
      inputRef.current?.focus()
      return
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false
      if (!hidden) {
        launcherButtonRef.current?.focus()
      }
    }
  }, [isOpen, hidden])

  const handleOpenWhatsapp = (url: string) => {
    void trackStoreEventAction(storeId, 'WHATSAPP_CLICK')
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim()
    if (!trimmed || isLoading) return

    const historyPayload: CatalogChatMessage[] = messages
      .filter((entry) => !entry.isError)
      .slice(-CATALOG_CHAT_MAX_HISTORY)
      .map((entry) => ({
        role: entry.role,
        content: entry.content,
      }))

    const userEntry: WidgetChatEntry = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    }

    setMessages((prev) => [...prev, userEntry])
    setInput('')
    setIsLoading(true)

    try {
      const response = await fetch('/api/catalog-ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeSlug,
          message: trimmed,
          history: historyPayload,
        }),
      })

      const data = (await response.json().catch(() => ({}))) as Partial<
        CatalogChatApiResponse & { error?: string }
      >

      if (!response.ok) {
        const rawError =
          typeof data?.error === 'string' ? data.error.trim() : ''
        const friendlyError =
          !rawError || response.status >= 500
            ? formatAiErrorMessage(rawError)
            : rawError

        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content: friendlyError,
            whatsappUrl: data?.whatsappUrl ?? whatsappFallbackUrl,
            suggestWhatsapp: Boolean(data?.whatsappUrl ?? whatsappFallbackUrl),
            isError: true,
          },
        ])
        return
      }

      const replyText =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : 'No pude generar una respuesta en este momento.'

      const suggestWhatsapp = Boolean(data?.suggestWhatsapp && data?.whatsappUrl)
      const recommendedProducts = Array.isArray(data?.recommendedProducts)
        ? data.recommendedProducts.slice(0, 3)
        : []

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          whatsappUrl: suggestWhatsapp ? data.whatsappUrl : null,
          suggestWhatsapp,
          recommendedProducts,
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: formatAiErrorMessage(err),
          whatsappUrl: whatsappFallbackUrl,
          suggestWhatsapp: Boolean(whatsappFallbackUrl),
          isError: true,
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddRecommended = (product: RecommendedCatalogProduct) => {
    if (!product.hasAvailableVariants) return

    if (product.hasAddons && onOpenProductDetail) {
      setIsOpen(false)
      onOpenProductDetail(product)
      return
    }

    if (!onAddToCart) return

    onAddToCart(
      {
        productId: product.id,
        productName: product.name,
        color: product.defaultColor,
        size: product.defaultSize,
        retailPrice: product.retailPrice,
        wholesalePrice: product.wholesalePrice,
        variantPriceOverride: product.variantPriceOverride,
        maxStock: product.maxStock,
      },
      1
    )

    setAddedProductId(product.id)
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current)
    addedTimerRef.current = setTimeout(() => setAddedProductId(null), 1200)
  }

  const handleOpenDetail = (product: RecommendedCatalogProduct) => {
    if (!onOpenProductDetail) return
    setIsOpen(false)
    onOpenProductDetail(product)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void sendMessage(input)
  }

  const hasUserMessages = messages.some((entry) => entry.role === 'user')
  const launcherPositionClass = hasCartItems
    ? 'bottom-36 sm:bottom-32'
    : 'bottom-5'

  return (
    <>
      {!isOpen && !hidden && (
        <button
          ref={launcherButtonRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Abrir asistente de tienda"
          style={{
            backgroundColor: `var(--brand-primary, ${primaryColor})`,
            color: 'var(--brand-primary-fg, #ffffff)',
          }}
          className={`fixed right-4 ${launcherPositionClass} z-40 inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-3 text-xs font-bold shadow-xl ring-1 ring-black/10 transition-all hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2`}
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
          <span>Asistente IA</span>
        </button>
      )}

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:justify-end sm:p-5"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsOpen(false)
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="catalog-ai-title"
            className={`flex h-[82dvh] max-h-[620px] w-full flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:h-[560px] sm:max-h-[calc(100dvh-2.5rem)] sm:max-w-md sm:rounded-3xl ${theme.panel} ${theme.border}`}
          >
            {/* Cabecera */}
            <div
              className={`flex items-center justify-between gap-3 border-b px-4 py-3.5 ${theme.border}`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  style={{
                    backgroundColor: `var(--brand-primary, ${primaryColor})`,
                    color: 'var(--brand-primary-fg, #ffffff)',
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                >
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2
                    id="catalog-ai-title"
                    className={`truncate text-sm font-extrabold ${theme.heading}`}
                  >
                    Asistente de {storeName}
                  </h2>
                  <p className={`text-[11px] ${theme.muted}`}>
                    Respuestas al instante del catálogo
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar asistente"
                className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 ${theme.closeButton}`}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {/* Conversación */}
            <div
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
            >
              {/* Mensaje de bienvenida */}
              <div
                className={`max-w-[88%] self-start rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs leading-relaxed ${theme.cardSoft} ${theme.text}`}
              >
                {greetingText}
              </div>

              {/* Sugerencias rápidas iniciales */}
              {!hasUserMessages && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {resolvedQuickReplyChips.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isLoading}
                      onClick={() => void sendMessage(prompt)}
                      className={`min-h-9 cursor-pointer rounded-full border px-3 py-2 text-left text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 ${theme.chip}`}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((entry) => {
                const isUser = entry.role === 'user'
                const hasRecommendations =
                  !isUser &&
                  Array.isArray(entry.recommendedProducts) &&
                  entry.recommendedProducts.length > 0

                return (
                  <div
                    key={entry.id}
                    className={`flex flex-col gap-2 ${
                      isUser
                        ? 'max-w-[88%] self-end items-end'
                        : 'w-full self-start items-start'
                    }`}
                  >
                    <div
                      style={
                        isUser
                          ? {
                              backgroundColor: `var(--brand-primary, ${primaryColor})`,
                              color: 'var(--brand-primary-fg, #ffffff)',
                            }
                          : undefined
                      }
                      className={
                        isUser
                          ? 'whitespace-pre-line rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs leading-relaxed shadow-xs'
                          : entry.isError
                            ? 'max-w-[88%] whitespace-pre-line rounded-2xl rounded-tl-sm border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950'
                            : `max-w-[88%] whitespace-pre-line rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs leading-relaxed ${theme.cardSoft} ${theme.text}`
                      }
                    >
                      {entry.content}
                    </div>

                    {hasRecommendations && (
                      <div className="flex w-full gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                        {entry.recommendedProducts!.map((product) => {
                          const isAdded = addedProductId === product.id
                          const monogram =
                            product.name.trim().charAt(0).toUpperCase() || '?'

                          return (
                            <article
                              key={product.id}
                              className={`flex w-40 shrink-0 flex-col overflow-hidden rounded-2xl border p-2 shadow-2xs ${theme.card}`}
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(product)}
                                disabled={!onOpenProductDetail}
                                aria-label={`Ver detalle de ${product.name}`}
                                className={`relative aspect-square w-full overflow-hidden rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 ${theme.imageBg} ${
                                  onOpenProductDetail ? 'cursor-pointer' : 'cursor-default'
                                }`}
                              >
                                {product.imageUrl ? (
                                  <Image
                                    src={product.imageUrl}
                                    alt=""
                                    fill
                                    sizes="160px"
                                    className="object-cover"
                                  />
                                ) : (
                                  <div
                                    aria-hidden="true"
                                    className="flex h-full w-full items-center justify-center bg-gradient-to-br from-stone-100 via-stone-50 to-stone-200 text-xl font-black text-stone-400"
                                  >
                                    {monogram}
                                  </div>
                                )}
                              </button>

                              <div className="mt-2 flex flex-1 flex-col justify-between gap-2">
                                <div className="min-w-0">
                                  <h3
                                    className={`truncate text-xs font-bold ${theme.heading}`}
                                    title={product.name}
                                  >
                                    {product.name}
                                  </h3>
                                  <p className={`mt-0.5 text-xs font-extrabold ${theme.heading}`}>
                                    ${product.price.toLocaleString('es-MX')} MXN
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={
                                      !product.hasAvailableVariants ||
                                      (!onAddToCart &&
                                        !(product.hasAddons && onOpenProductDetail))
                                    }
                                    onClick={() => handleAddRecommended(product)}
                                    style={
                                      product.hasAvailableVariants
                                        ? {
                                            backgroundColor: `var(--brand-primary, ${primaryColor})`,
                                            color: 'var(--brand-primary-fg, #ffffff)',
                                          }
                                        : undefined
                                    }
                                    className={`inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                                      !product.hasAvailableVariants
                                        ? 'border border-border bg-surface-subtle text-text-muted'
                                        : ''
                                    }`}
                                  >
                                    {!product.hasAvailableVariants ? (
                                      <span>Agotado</span>
                                    ) : isAdded ? (
                                      <>
                                        <Check className="h-3.5 w-3.5" aria-hidden />
                                        <span>Agregado</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3.5 w-3.5" aria-hidden />
                                        <span>Agregar</span>
                                      </>
                                    )}
                                  </button>

                                  {onOpenProductDetail && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDetail(product)}
                                      aria-label={`Ver detalle de ${product.name}`}
                                      className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 ${theme.chip}`}
                                    >
                                      <Eye className="h-3.5 w-3.5" aria-hidden />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    )}

                    {!isUser && entry.suggestWhatsapp && entry.whatsappUrl && (
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsapp(entry.whatsappUrl!)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-2 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        <span>Hablar por WhatsApp</span>
                      </button>
                    )}
                  </div>
                )
              })}

              {isLoading && (
                <div
                  className={`max-w-[75%] self-start rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs ${theme.cardSoft} ${theme.muted}`}
                >
                  Consultando el catálogo...
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Caja de envío */}
            <div className={`border-t px-4 py-3 ${theme.border} ${theme.panel}`}>
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  aria-label="Escribe tu pregunta para el asistente"
                  value={input}
                  maxLength={CATALOG_CHAT_MAX_MESSAGE_LENGTH}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Pregunta por productos, precios o envíos..."
                  disabled={isLoading}
                  className={`h-11 min-w-0 flex-1 rounded-xl border px-3.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 ${theme.input}`}
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label="Enviar pregunta"
                  style={{
                    backgroundColor: `var(--brand-primary, ${primaryColor})`,
                    color: 'var(--brand-primary-fg, #ffffff)',
                  }}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl shadow-xs transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-4 w-4" aria-hidden />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
