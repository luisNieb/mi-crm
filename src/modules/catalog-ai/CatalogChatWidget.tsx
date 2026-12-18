'use client'

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { MessageCircle, Send, Sparkles, X } from 'lucide-react'
import type { BusinessType } from '@/src/generated/prisma'
import { trackStoreEventAction } from '@/src/app/actions/store.actions'
import { formatAiErrorMessage } from '@/src/lib/ai-errors'
import {
  getSurfaceThemeClasses,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import {
  CATALOG_CHAT_MAX_HISTORY,
  CATALOG_CHAT_MAX_MESSAGE_LENGTH,
} from './catalog-ai.schema'
import type { CatalogChatApiResponse, CatalogChatMessage } from './catalog-ai.types'

interface WidgetChatEntry extends CatalogChatMessage {
  id: string
  whatsappUrl?: string | null
  suggestWhatsapp?: boolean
  isError?: boolean
}

interface CatalogChatWidgetProps {
  storeId: string
  storeSlug: string
  storeName: string
  businessType: BusinessType
  welcomeMessage: string | null
  primaryColor: string
  surfaceTheme: SurfaceTheme
  whatsappFallbackUrl: string | null
  hasCartItems: boolean
  hidden?: boolean
}

function getQuickPrompts(businessType: BusinessType): string[] {
  if (businessType === 'FOOD') {
    return [
      '¿Qué horarios manejan hoy?',
      '¿Tienen envío a domicilio?',
      '¿Qué opciones recomiendan?',
    ]
  }
  return [
    '¿Tienen precios de mayoreo?',
    '¿Hacen envíos y cuánto cuesta?',
    '¿Cuál es su horario de atención?',
  ]
}

export function CatalogChatWidget({
  storeId,
  storeSlug,
  storeName,
  businessType,
  welcomeMessage,
  primaryColor,
  surfaceTheme,
  whatsappFallbackUrl,
  hasCartItems,
  hidden = false,
}: CatalogChatWidgetProps) {
  const theme = getSurfaceThemeClasses(surfaceTheme)
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<WidgetChatEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const greetingText = useMemo(
    () =>
      welcomeMessage?.trim() ||
      `¡Hola! Soy el asistente de ${storeName}. Pregúntame por precios, disponibilidad, envíos u horarios.`,
    [welcomeMessage, storeName]
  )

  const quickPrompts = useMemo(
    () => getQuickPrompts(businessType),
    [businessType]
  )

  useEffect(() => {
    if (!isOpen) return
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [isOpen, messages, isLoading])

  useEffect(() => {
    if (!isOpen) return
    const timer = setTimeout(() => inputRef.current?.focus(), 120)
    return () => clearTimeout(timer)
  }, [isOpen])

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

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          whatsappUrl: suggestWhatsapp ? data.whatsappUrl : null,
          suggestWhatsapp,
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

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void sendMessage(input)
  }

  const launcherPositionClass = hasCartItems ? 'bottom-28' : 'bottom-5'

  return (
    <>
      {!isOpen && !hidden && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Abrir asistente de tienda"
          style={{
            backgroundColor: `var(--brand-primary, ${primaryColor})`,
            color: 'var(--brand-primary-fg, #ffffff)',
          }}
          className={`fixed right-4 ${launcherPositionClass} z-40 inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-3 text-xs font-bold shadow-xl ring-1 ring-black/10 transition-all hover:scale-[1.02] active:scale-[0.98]`}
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
            className={`flex h-[82dvh] max-h-[620px] w-full flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:h-[560px] sm:max-w-md sm:rounded-3xl ${theme.panel} ${theme.border}`}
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
                className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full ${theme.closeButton}`}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {/* Conversación */}
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
              {/* Mensaje de bienvenida */}
              <div
                className={`max-w-[88%] self-start rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs leading-relaxed ${theme.cardSoft} ${theme.text}`}
              >
                {greetingText}
              </div>

              {/* Sugerencias rápidas iniciales */}
              {messages.length === 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isLoading}
                      onClick={() => void sendMessage(prompt)}
                      className={`cursor-pointer rounded-full border px-3 py-1.5 text-left text-[11px] font-semibold transition-colors ${theme.chip}`}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((entry) => {
                const isUser = entry.role === 'user'
                return (
                  <div
                    key={entry.id}
                    className={`flex max-w-[88%] flex-col gap-1.5 ${
                      isUser ? 'self-end items-end' : 'self-start items-start'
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
                            ? 'whitespace-pre-line rounded-2xl rounded-tl-sm border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950'
                            : `whitespace-pre-line rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs leading-relaxed ${theme.cardSoft} ${theme.text}`
                      }
                    >
                      {entry.content}
                    </div>

                    {!isUser && entry.suggestWhatsapp && entry.whatsappUrl && (
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsapp(entry.whatsappUrl!)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-emerald-700"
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
                  value={input}
                  maxLength={CATALOG_CHAT_MAX_MESSAGE_LENGTH}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Pregunta por productos, precios o envíos..."
                  disabled={isLoading}
                  className={`h-11 min-w-0 flex-1 rounded-xl border px-3.5 text-xs focus:outline-none ${theme.input}`}
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label="Enviar pregunta"
                  style={{
                    backgroundColor: `var(--brand-primary, ${primaryColor})`,
                    color: 'var(--brand-primary-fg, #ffffff)',
                  }}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl shadow-xs transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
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
