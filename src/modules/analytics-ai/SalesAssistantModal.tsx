'use client'

import { useState } from 'react'
import { useVoiceRecorder } from '@/src/hooks/useVoiceRecorder'
import { Button } from '@/src/components/ui/Button'
import { formatAiErrorMessage } from '@/src/lib/ai-errors'

const QUICK_PROMPTS = [
  '¿Cómo me fue en ventas los últimos 5 días?',
  '¿Cuáles son mis 3 modelos más vendidos?',
  '¿Qué productos tienen pocas existencias y cuánto tengo por confirmar?',
]

interface SalesAssistantModalProps {
  onClose: () => void
}

export function SalesAssistantModal({ onClose }: SalesAssistantModalProps) {
  const voice = useVoiceRecorder()
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const submitQuery = async (customText?: string) => {
    const textToSend = (customText ?? question).trim()
    const hasAudio = Boolean(voice.audioBlob && voice.audioBlob.size > 0)

    if (!textToSend && !hasAudio) {
      setError('Escribe una pregunta o graba un audio primero.')
      return
    }

    setError(null)
    setIsLoading(true)

    try {
      const formData = new FormData()
      if (textToSend) formData.append('question', textToSend)
      if (hasAudio && voice.audioBlob) {
        formData.append('audio', voice.audioBlob, 'consulta.webm')
      }

      const res = await fetch('/api/ai/sales-summary', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()

      if (!res.ok) {
        const rawError =
          typeof data?.error === 'string' ? data.error.trim() : ''
        const shouldFormat =
          !rawError ||
          res.status >= 500 ||
          rawError.startsWith('{') ||
          rawError.startsWith('[')

        setError(shouldFormat ? formatAiErrorMessage(rawError) : rawError)
        return
      }

      setAnswer(data.answer)
      if (hasAudio) voice.resetAudio()
    } catch (err) {
      setError(formatAiErrorMessage(err))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-gray-900">
              ✨ Analista IA de Ventas
            </h3>
            <p className="text-[11px] text-gray-500">
              Pregunta por voz o texto sobre tus ingresos, pedidos y stock
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Contenido */}
        <div className="my-3 flex-1 overflow-y-auto flex flex-col gap-3">
          {/* Sugerencias rápidas */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-gray-500">
              Consultas rápidas:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isLoading || voice.isRecording}
                  onClick={() => {
                    setQuestion(prompt)
                    void submitQuery(prompt)
                  }}
                  className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-2.5 py-1.5 text-left text-[11px] font-semibold text-indigo-900 transition-colors hover:bg-indigo-100 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Entrada de texto + Grabador de voz */}
          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 flex flex-col gap-2.5">
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ej. Dame un resumen de ventas de los últimos 5 días..."
              className="w-full rounded-xl border border-gray-300 bg-white p-2.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2">
              {!voice.isRecording ? (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={voice.startRecording}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-800 hover:bg-gray-100 cursor-pointer"
                >
                  <span>🎙️</span>
                  <span>
                    {voice.audioBlob ? 'Grabar de nuevo' : 'Preguntar por voz'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={voice.stopRecording}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white animate-pulse cursor-pointer"
                >
                  <span>⏹ Detener ({voice.durationSeconds}s)</span>
                </button>
              )}

              <Button
                type="button"
                size="sm"
                isLoading={isLoading}
                disabled={
                  isLoading ||
                  voice.isRecording ||
                  (!question.trim() && !voice.audioBlob)
                }
                onClick={() => submitQuery()}
              >
                Analizar ✨
              </Button>
            </div>

            {voice.audioBlob && !voice.isRecording && (
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                <span>✓ Audio listo ({voice.durationSeconds}s)</span>
                <button
                  type="button"
                  onClick={voice.resetAudio}
                  className="text-red-600 hover:underline cursor-pointer"
                >
                  Quitar audio
                </button>
              </div>
            )}

            {voice.micError && (
              <p className="text-[11px] font-medium text-red-600">
                {voice.micError}
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Respuesta de Gemini */}
          {answer && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-indigo-900">
                <span>📊 Resumen ejecutivo</span>
              </div>
              <div className="whitespace-pre-line text-xs leading-relaxed text-gray-800">
                {answer}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}