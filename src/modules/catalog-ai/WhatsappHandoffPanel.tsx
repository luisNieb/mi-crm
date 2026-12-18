'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronUp, MessageCircle, RotateCcw } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import { reactivateWhatsappBotAction } from './catalog-ai.actions'
import type { PausedWhatsappConversationItem } from './catalog-ai.types'
import { formatWhatsappPhoneLabel } from './whatsapp-history'

interface WhatsappHandoffPanelProps {
  initialConversations: PausedWhatsappConversationItem[]
}

const dateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: MEXICO_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
})

function formatConversationTimestamp(isoDate: string): string {
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return ''
  return dateTimeFormatter.format(parsed)
}

export function WhatsappHandoffPanel({
  initialConversations,
}: WhatsappHandoffPanelProps) {
  const router = useRouter()
  const [conversations, setConversations] =
    useState<PausedWhatsappConversationItem[]>(initialConversations)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [reactivatingId, setReactivatingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const handleReactivate = async (conversation: PausedWhatsappConversationItem) => {
    if (reactivatingId) return
    setError(null)
    setFeedback(null)
    setReactivatingId(conversation.id)

    try {
      const result = await reactivateWhatsappBotAction({
        conversationId: conversation.id,
      })

      if ('error' in result) {
        setError(result.error)
        return
      }

      setConversations((prev) =>
        prev.filter((item) => item.id !== conversation.id)
      )
      setExpandedId((prev) => (prev === conversation.id ? null : prev))
      setFeedback(
        `Bot reactivado para ${formatWhatsappPhoneLabel(conversation.customerPhone)}.`
      )
      router.refresh()
    } catch {
      setError('No se pudo conectar con el servidor para reactivar el bot.')
    } finally {
      setReactivatingId(null)
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageCircle
            className="h-3.5 w-3.5 text-emerald-600"
            aria-hidden="true"
          />
          <h3 className="text-[11px] font-bold text-gray-800">
            Conversaciones en espera (WhatsApp)
          </h3>
          {conversations.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
              {conversations.length}
            </span>
          )}
        </div>
      </div>

      <p className="mt-0.5 text-xs text-gray-500">
        Cuando el asistente deriva un chat a un asesor humano, el bot se pausa
        hasta que lo reactives aquí.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700"
        >
          {error}
        </p>
      )}

      {feedback && (
        <p
          role="status"
          aria-live="polite"
          className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800"
        >
          ✓ {feedback}
        </p>
      )}

      {conversations.length === 0 ? (
        <p className="mt-2.5 rounded-lg border border-dashed border-gray-200 bg-white px-3 py-2 text-[11px] text-gray-500">
          No hay conversaciones en pausa en este momento.
        </p>
      ) : (
        <ul className="mt-2.5 flex flex-col gap-2">
          {conversations.map((conversation) => {
            const isExpanded = expandedId === conversation.id
            const isReactivating = reactivatingId === conversation.id
            const phoneLabel = formatWhatsappPhoneLabel(
              conversation.customerPhone
            )
            const timestampLabel = formatConversationTimestamp(
              conversation.updatedAt
            )

            return (
              <li
                key={conversation.id}
                className="rounded-xl border border-gray-200/80 bg-white p-2.5"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-bold text-gray-900">
                        {phoneLabel}
                      </span>
                      {timestampLabel && (
                        <span className="text-xs text-gray-500">
                          {timestampLabel}
                        </span>
                      )}
                    </div>
                    {conversation.messages.length > 0 && (
                      <p className="mt-0.5 truncate text-[11px] text-gray-500">
                        {
                          conversation.messages[
                            conversation.messages.length - 1
                          ]?.content
                        }
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {conversation.messages.length > 0 && (
                      <button
                        type="button"
                        disabled={Boolean(reactivatingId)}
                        onClick={() =>
                          setExpandedId(isExpanded ? null : conversation.id)
                        }
                        aria-expanded={isExpanded}
                        aria-controls={`handoff-history-${conversation.id}`}
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 disabled:opacity-50"
                      >
                        <span>
                          {isExpanded
                            ? 'Ocultar'
                            : `Historial (${conversation.messages.length})`}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={isReactivating}
                      disabled={Boolean(reactivatingId)}
                      onClick={() => void handleReactivate(conversation)}
                      className="h-10 px-3 text-[11px]"
                    >
                      {!isReactivating && (
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>Reactivar bot</span>
                    </Button>
                  </div>
                </div>

                {isExpanded && conversation.messages.length > 0 && (
                  <div
                    id={`handoff-history-${conversation.id}`}
                    className="mt-2.5 flex flex-col gap-1.5 border-t border-gray-100 pt-2"
                  >
                    {conversation.messages.map((msg, index) => (
                      <div
                        key={`${conversation.id}-${index}`}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] leading-snug ${
                          msg.role === 'user'
                            ? 'border border-gray-200 bg-gray-50 text-gray-800'
                            : 'border border-indigo-100 bg-indigo-50/70 text-indigo-950'
                        }`}
                      >
                        <span className="mr-1.5 font-bold">
                          {msg.role === 'user' ? 'Cliente:' : 'Bot:'}
                        </span>
                        <span className="whitespace-pre-line">
                          {msg.content}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
