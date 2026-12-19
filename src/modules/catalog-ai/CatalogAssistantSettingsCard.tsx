'use client'

import { useMemo, useState, useTransition } from 'react'
import { Lock, Sparkles } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { updateCatalogAssistantSettingsAction } from './catalog-ai.actions'
import {
  DEFAULT_QUICK_REPLY_CHIPS,
  MAX_QUICK_REPLY_CHIP_LENGTH,
  MAX_QUICK_REPLY_CHIPS,
  normalizeQuickReplyChips,
} from './catalog-ai.quick-replies'
import {
  ASSISTANT_INSTRUCTIONS_MAX_LENGTH,
  ASSISTANT_WELCOME_MAX_LENGTH,
} from './catalog-ai.schema'
import { WhatsappHandoffPanel } from './WhatsappHandoffPanel'
import type {
  PausedWhatsappConversationItem,
  StoreAssistantSettings,
  UnresolvedAssistantQueryItem,
} from './catalog-ai.types'

interface CatalogAssistantSettingsCardProps {
  initialSettings: StoreAssistantSettings
  unresolvedQueries?: UnresolvedAssistantQueryItem[]
  pausedWhatsappConversations?: PausedWhatsappConversationItem[]
}

function toQuickReplySlots(chips?: readonly string[] | null): string[] {
  const normalized = normalizeQuickReplyChips(chips)
  return Array.from(
    { length: MAX_QUICK_REPLY_CHIPS },
    (_, index) => normalized[index] ?? ''
  )
}

export function CatalogAssistantSettingsCard({
  initialSettings,
  unresolvedQueries = [],
  pausedWhatsappConversations = [],
}: CatalogAssistantSettingsCardProps) {
  const [saved, setSaved] = useState<StoreAssistantSettings>(initialSettings)
  const [enabled, setEnabled] = useState(initialSettings.enabled)
  const [welcomeMessage, setWelcomeMessage] = useState(
    initialSettings.welcomeMessage
  )
  const [customInstructions, setCustomInstructions] = useState(
    initialSettings.customInstructions
  )
  const [quickReplyChips, setQuickReplyChips] = useState<string[]>(() =>
    toQuickReplySlots(initialSettings.quickReplyChips)
  )
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const normalizedChips = useMemo(
    () => normalizeQuickReplyChips(quickReplyChips),
    [quickReplyChips]
  )
  const savedNormalizedChips = useMemo(
    () => normalizeQuickReplyChips(saved.quickReplyChips),
    [saved.quickReplyChips]
  )

  const isDirty = useMemo(() => {
    const chipsChanged =
      normalizedChips.length !== savedNormalizedChips.length ||
      normalizedChips.some((chip, idx) => chip !== savedNormalizedChips[idx])

    return (
      enabled !== saved.enabled ||
      welcomeMessage.trim() !== saved.welcomeMessage.trim() ||
      customInstructions.trim() !== saved.customInstructions.trim() ||
      chipsChanged
    )
  }, [
    enabled,
    welcomeMessage,
    customInstructions,
    normalizedChips,
    savedNormalizedChips,
    saved,
  ])

  const limit = Math.max(1, saved.monthlyMessageLimit)
  const used = Math.max(0, saved.monthlyMessagesUsed)
  const usageRatio = Math.min(1, used / limit)
  const usagePercent = Math.round(usageRatio * 100)

  const handleChipChange = (index: number, value: string) => {
    setQuickReplyChips((prev) =>
      prev.map((item, idx) => (idx === index ? value : item))
    )
    setError(null)
    setSuccess(null)
  }

  const handleSave = () => {
    if (isPending || !saved.isPro) return
    setError(null)
    setSuccess(null)

    startTransition(async () => {
      const result = await updateCatalogAssistantSettingsAction({
        enabled,
        welcomeMessage: welcomeMessage.trim() || null,
        customInstructions: customInstructions.trim() || null,
        quickReplyChips: normalizedChips,
      })

      if ('error' in result) {
        setError(result.error)
        return
      }

      setSaved(result.settings)
      setEnabled(result.settings.enabled)
      setWelcomeMessage(result.settings.welcomeMessage)
      setCustomInstructions(result.settings.customInstructions)
      setQuickReplyChips(toQuickReplySlots(result.settings.quickReplyChips))
      setSuccess('Asistente IA guardado.')
      setTimeout(() => setSuccess(null), 3000)
    })
  }

  if (!saved.isPro) {
    return (
      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Sparkles className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-gray-900">
                  Asistente IA en catálogo público
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
                  <Lock className="h-2.5 w-2.5" aria-hidden />
                  PLAN PRO
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-gray-500">
                Activa un chat inteligente 24/7 en tu catálogo público para
                responder precios, existencias, envíos, horarios y políticas con
                botón directo a tu WhatsApp.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/50 px-3 py-2.5 text-[11px] font-medium text-indigo-900">
          Esta función se habilita al activar el <strong>Plan Pro</strong> de tu
          tienda.
        </div>
      </section>
    )
  }

  return (
    <section
      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs"
      onKeyDown={(event) => {
        if (
          event.key === 'Enter' &&
          (event.target as HTMLElement | null)?.tagName === 'INPUT'
        ) {
          event.preventDefault()
          handleSave()
        }
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-gray-900">
              Asistente IA en catálogo público
            </h2>
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
              PRO
            </span>
          </div>
          <p className="mt-0.5 text-xs text-gray-500">
            Responde automáticamente dudas de clientes sobre tu catálogo,
            horarios y envíos con salto directo a WhatsApp.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Asistente IA en catálogo público"
          onClick={() => {
            setEnabled(!enabled)
            setError(null)
            setSuccess(null)
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${
            enabled ? 'bg-gray-900' : 'bg-gray-200'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Medidor de uso mensual */}
      <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-3">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-gray-700">
            Consumo mensual del asistente
          </span>
          <span className="font-bold text-gray-900">
            {used.toLocaleString('es-MX')} / {limit.toLocaleString('es-MX')}{' '}
            mensajes ({usagePercent}%)
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={used}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-label="Consumo mensual del asistente"
          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-200"
        >
          <div
            style={{ width: `${usagePercent}%` }}
            className={`h-full rounded-full transition-all ${
              usageRatio >= 1
                ? 'bg-red-500'
                : usageRatio >= 0.8
                  ? 'bg-amber-500'
                  : 'bg-indigo-600'
            }`}
          />
        </div>
        <p className="mt-1 text-xs text-gray-500">
          El contador se reinicia automáticamente al inicio de cada mes (hora de
          México).
        </p>
      </div>

      {enabled && (
        <div className="mt-4 flex flex-col gap-3.5">
          <div>
            <label
              htmlFor="assistant-welcome-message"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Mensaje de bienvenida (opcional)
            </label>
            <input
              id="assistant-welcome-message"
              type="text"
              maxLength={ASSISTANT_WELCOME_MAX_LENGTH}
              value={welcomeMessage}
              onChange={(event) => setWelcomeMessage(event.target.value)}
              placeholder="¡Hola! Pregúntame por precios, tallas disponibles, envíos u horarios."
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
            />
            <p className="mt-1 text-xs text-gray-500">
              {welcomeMessage.length}/{ASSISTANT_WELCOME_MAX_LENGTH} caracteres.
            </p>
          </div>

          <div>
            <label
              htmlFor="assistant-custom-instructions"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Preguntas frecuentes, métodos de pago y políticas (opcional)
            </label>
            <textarea
              id="assistant-custom-instructions"
              rows={4}
              maxLength={ASSISTANT_INSTRUCTIONS_MAX_LENGTH}
              value={customInstructions}
              onChange={(event) => setCustomInstructions(event.target.value)}
              placeholder="Ej. Aceptamos efectivo, transferencia y tarjeta. Envíos locales el mismo día comprando antes de las 3:00 PM. Cambios dentro de los primeros 7 días."
              className="w-full rounded-xl border border-gray-300 bg-white p-3 text-xs leading-relaxed text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
            />
            <p className="mt-1 text-xs text-gray-500">
              {customInstructions.length}/{ASSISTANT_INSTRUCTIONS_MAX_LENGTH}{' '}
              caracteres. El asistente usará estos datos junto con tu catálogo
              en vivo.
            </p>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="block text-[11px] font-semibold text-gray-600">
                Preguntas rápidas del chat
              </span>
              <span className="text-xs text-gray-500">
                Máx. {MAX_QUICK_REPLY_CHIP_LENGTH} caracteres c/u
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEFAULT_QUICK_REPLY_CHIPS.map((placeholder, index) => (
                <input
                  key={placeholder}
                  id={`assistant-quick-chip-${index + 1}`}
                  type="text"
                  maxLength={MAX_QUICK_REPLY_CHIP_LENGTH}
                  value={quickReplyChips[index] ?? ''}
                  onChange={(event) =>
                    handleChipChange(index, event.target.value)
                  }
                  placeholder={placeholder}
                  aria-label={`Pregunta rápida ${index + 1}`}
                  className="h-9 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-text-muted focus:border-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
                />
              ))}
            </div>

            <p className="mt-1.5 text-xs text-gray-500">
              Si dejas estos campos vacíos, se mostrarán las preguntas sugeridas
              por defecto.
            </p>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700"
        >
          {error}
        </p>
      )}

      {success && (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800"
        >
          ✓ {success}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
            isDirty ? 'text-status-warning' : 'text-status-success'
          }`}
        >
          {isDirty ? 'Cambios sin guardar' : '✓ Guardado'}
        </span>

        <Button
          type="button"
          size="sm"
          isLoading={isPending}
          disabled={!isDirty || isPending}
          onClick={handleSave}
        >
          Guardar asistente
        </Button>
      </div>

      {/* Analítica ligera de dudas derivadas a WhatsApp */}
      <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11px] font-bold text-gray-800">
            Dudas frecuentes sin resolver (últimos 30 días)
          </h3>
          {unresolvedQueries.length > 0 && (
            <span className="text-xs font-semibold text-gray-500">
              Top {unresolvedQueries.length} recientes
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-gray-500">
          Agrégalas a tus FAQs o políticas para que el asistente las responda
          solo.
        </p>

        {unresolvedQueries.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-gray-200 bg-white px-3 py-2 text-[11px] text-gray-500">
            Aún no hay preguntas derivadas a WhatsApp en los últimos 30 días.
          </p>
        ) : (
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {unresolvedQueries.slice(0, 5).map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-gray-200/80 bg-white px-2.5 py-2"
              >
                <p className="min-w-0 flex-1 text-[11px] leading-snug text-gray-800">
                  “{item.queryText}”
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  {item.count > 1 && (
                    <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-700">
                      ×{item.count}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      item.channel === 'whatsapp'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    {item.channel === 'whatsapp' ? 'WhatsApp' : 'Web'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Panel de conversaciones de WhatsApp en espera */}
      <WhatsappHandoffPanel
        initialConversations={pausedWhatsappConversations}
      />
    </section>
  )
}
