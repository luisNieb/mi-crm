'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  prepareImageForUpload,
  type PreparedProductImage,
} from '@/src/lib/image-studio'

function revokeUrl(url: string | null) {
  if (url) URL.revokeObjectURL(url)
}

interface CommittedPreviewUrls {
  raw: string | null
  original: string | null
  cutout: string | null
}

/**
 * Orquesta la preparación local de una imagen (pre-resize + remoción de fondo
 * opcional) con progreso, fallback y vistas previas conmutables.
 *
 * Los object URLs se revocan únicamente después de que React confirmó las
 * nuevas URLs (o al desmontar el hook), nunca durante una transición de blob.
 */
export function useImageStudio() {
  const [prepared, setPrepared] = useState<PreparedProductImage | null>(null)
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null)
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<string | null>(
    null
  )
  const [cutoutPreviewUrl, setCutoutPreviewUrl] = useState<string | null>(null)
  const [showCutout, setShowCutout] = useState(false)
  const [isPreparing, setIsPreparing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [warning, setWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runIdRef = useRef(0)
  const committedUrlsRef = useRef<CommittedPreviewUrls>({
    raw: null,
    original: null,
    cutout: null,
  })
  const previousCommittedUrlsRef = useRef<CommittedPreviewUrls>({
    raw: null,
    original: null,
    cutout: null,
  })

  // Después de cada commit, revocamos solo las URLs que ya fueron reemplazadas.
  useEffect(() => {
    const nextUrls: CommittedPreviewUrls = {
      raw: rawPreviewUrl,
      original: originalPreviewUrl,
      cutout: cutoutPreviewUrl,
    }
    const previous = previousCommittedUrlsRef.current
    const live = new Set(
      [nextUrls.raw, nextUrls.original, nextUrls.cutout].filter(
        (url): url is string => Boolean(url)
      )
    )

    for (const oldUrl of [previous.raw, previous.original, previous.cutout]) {
      if (oldUrl && !live.has(oldUrl)) revokeUrl(oldUrl)
    }

    committedUrlsRef.current = nextUrls
    previousCommittedUrlsRef.current = nextUrls
  }, [rawPreviewUrl, originalPreviewUrl, cutoutPreviewUrl])

  useEffect(() => {
    return () => {
      runIdRef.current += 1
      const current = committedUrlsRef.current
      const live = new Set(
        [current.raw, current.original, current.cutout].filter(
          (url): url is string => Boolean(url)
        )
      )
      live.forEach((url) => revokeUrl(url))
      committedUrlsRef.current = { raw: null, original: null, cutout: null }
      previousCommittedUrlsRef.current = {
        raw: null,
        original: null,
        cutout: null,
      }
    }
  }, [])

  const clear = useCallback(() => {
    runIdRef.current += 1
    setRawPreviewUrl(null)
    setOriginalPreviewUrl(null)
    setCutoutPreviewUrl(null)
    setPrepared(null)
    setShowCutout(false)
    setIsPreparing(false)
    setProgress(0)
    setWarning(null)
    setError(null)
  }, [])

  const prepare = useCallback(async (file: File, removeBg: boolean) => {
    const runId = runIdRef.current + 1
    runIdRef.current = runId

    setPrepared(null)
    setOriginalPreviewUrl(null)
    setCutoutPreviewUrl(null)
    setShowCutout(false)
    setWarning(null)
    setError(null)
    setIsPreparing(true)
    setProgress(0)

    // El preview crudo evita cualquier hueco mientras se procesa la imagen.
    setRawPreviewUrl(URL.createObjectURL(file))

    try {
      const result = await prepareImageForUpload(file, {
        removeBg,
        onProgress: (pct) => {
          if (runIdRef.current === runId) setProgress(pct)
        },
        onWarning: (message) => {
          if (runIdRef.current === runId) setWarning(message)
        },
      })

      if (runIdRef.current !== runId) return

      const nextOriginalUrl = URL.createObjectURL(result.originalFile)
      const nextCutoutUrl =
        result.hasTransparentBg && result.cutoutBlob
          ? URL.createObjectURL(result.cutoutBlob)
          : null

      setPrepared(result)
      setOriginalPreviewUrl(nextOriginalUrl)
      setCutoutPreviewUrl(nextCutoutUrl)
      setRawPreviewUrl(null)
      setShowCutout(Boolean(nextCutoutUrl))
      setWarning(result.warning ?? null)
      setProgress(100)
    } catch (err) {
      if (runIdRef.current !== runId) return
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'No se pudo procesar la imagen seleccionada.'
      )
      setProgress(0)
    } finally {
      if (runIdRef.current === runId) setIsPreparing(false)
    }
  }, [])

  const resolvedOriginalPreviewUrl = originalPreviewUrl || rawPreviewUrl
  const activePreviewUrl = showCutout && cutoutPreviewUrl
    ? cutoutPreviewUrl
    : resolvedOriginalPreviewUrl || cutoutPreviewUrl || null

  return {
    prepared,
    previews: {
      originalUrl: resolvedOriginalPreviewUrl,
      cutoutUrl: cutoutPreviewUrl,
    },
    originalPreviewUrl: resolvedOriginalPreviewUrl,
    cutoutPreviewUrl,
    activePreviewUrl,
    displayPreviewUrl: activePreviewUrl,
    rawPreviewUrl,
    showCutout,
    setShowCutout,
    isPreparing,
    progress,
    warning,
    error,
    prepare,
    clear,
  }
}
