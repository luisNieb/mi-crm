'use client'

import { useState, useRef, useCallback, useEffect } from 'react'

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [durationSeconds, setDurationSeconds] = useState(0)
  const [micError, setMicError] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  const startRecording = useCallback(async () => {
    setMicError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      // Seleccionamos un formato compatible tanto con Chrome/Android como con Safari/iOS
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : ''

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      chunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })
        const url = URL.createObjectURL(blob)
        setAudioBlob(blob)
        setAudioUrl(url)

        // Liberar el micrófono del dispositivo inmediatamente
        stream.getTracks().forEach((track) => track.stop())
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setIsRecording(true)
      setDurationSeconds(0)

      timerRef.current = setInterval(() => {
        setDurationSeconds((prev) => prev + 1)
      }, 1000)
    } catch (err) {
      if (!window.isSecureContext) {
        setMicError(
          'El micrófono requiere HTTPS o localhost. Si pruebas desde celular, usa pnpm next dev --experimental-https.'
        )
        return
      }

      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          setMicError(
            'Permiso denegado. Activa el micrófono en el ícono de ajustes junto a la URL.'
          )
          return
        }
        if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          setMicError(
            'No se detectó ningún micrófono conectado en este dispositivo. Usa el campo de texto abajo.'
          )
          return
        }
      }

      setMicError(
        'No se pudo iniciar el micrófono. Verifica los permisos del navegador o escribe abajo.'
      )
    }
  }, [])

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    setIsRecording(false)
    clearTimer()
  }, [])

  const resetAudio = useCallback(() => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl)
    }
    setAudioBlob(null)
    setAudioUrl(null)
    setDurationSeconds(0)
    setMicError(null)
  }, [audioUrl])

  useEffect(() => {
    return () => {
      clearTimer()
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  return {
    isRecording,
    audioBlob,
    audioUrl,
    durationSeconds,
    micError,
    startRecording,
    stopRecording,
    resetAudio,
  }
}