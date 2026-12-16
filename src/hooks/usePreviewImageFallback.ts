'use client'

import { useEffect, useRef, useState } from 'react'

type FallbackInput =
  | string
  | null
  | undefined
  | ReadonlyArray<string | null | undefined>

interface PreviewImageState {
  chainKey: string
  index: number
  src: string | null
  retriedCurrent: boolean
}

function normalizeCandidate(url: string | null | undefined): string {
  return typeof url === 'string' ? url.trim() : ''
}

function appendRetryParam(url: string, attempt: number): string {
  if (!/^https?:\/\//i.test(url)) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}_retry=${attempt}`
}

/**
 * Mantiene una cadena de URLs de vista previa resiliente:
 * - Reintenta una vez (tras 500 ms) una URL remota de Cloudinary que aún se
 *   está calentando.
 * - Si falla, avanza al siguiente fallback (p. ej. cutout sin sombra y luego
 *   la foto original), conservando siempre el recorte antes de descartarlo.
 * - Nunca devuelve una cadena vacía: si no hay URL válida devuelve null.
 */
export function usePreviewImageFallback(
  primaryUrl: string | null | undefined,
  fallbackUrl?: FallbackInput,
  retryDelayMs = 500
) {
  const rawCandidates = [
    normalizeCandidate(primaryUrl),
    ...(Array.isArray(fallbackUrl) ? fallbackUrl : [fallbackUrl]).map(
      normalizeCandidate
    ),
  ]
  const candidates = rawCandidates.filter(
    (url, index) => Boolean(url) && rawCandidates.indexOf(url) === index
  )
  const chainKey = candidates.join('|')
  const firstSrc = candidates[0] ?? null

  const [state, setState] = useState<PreviewImageState>(() => ({
    chainKey,
    index: 0,
    src: firstSrc,
    retriedCurrent: false,
  }))
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Si cambia la cadena (p. ej. al alternar recorte/original), reiniciamos el
  // estado durante el render para no reutilizar un fallback anterior.
  if (state.chainKey !== chainKey) {
    setState({
      chainKey,
      index: 0,
      src: firstSrc,
      retriedCurrent: false,
    })
  }

  useEffect(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [chainKey])

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  const isCurrentChain = state.chainKey === chainKey
  const currentIndex = isCurrentChain
    ? Math.min(state.index, Math.max(0, candidates.length - 1))
    : 0
  const retriedCurrent = isCurrentChain ? state.retriedCurrent : false
  const src = isCurrentChain && state.src ? state.src : firstSrc

  const handleError = (failedUrl?: string | null) => {
    if (candidates.length === 0) return

    const candidate = candidates[currentIndex] ?? null
    if (!candidate) return

    const attemptedUrl = normalizeCandidate(failedUrl) || src || candidate
    const isRemote = /^https?:\/\//i.test(candidate)
    const activeChainKey = chainKey

    if (!retriedCurrent && isRemote) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      setState({
        chainKey: activeChainKey,
        index: currentIndex,
        src: attemptedUrl,
        retriedCurrent: true,
      })
      const attemptNumber = currentIndex + 1
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null
        setState((previous) =>
          previous.chainKey === activeChainKey
            ? {
                chainKey: activeChainKey,
                index: currentIndex,
                src: appendRetryParam(candidate, attemptNumber),
                retriedCurrent: true,
              }
            : previous
        )
      }, retryDelayMs)
      return
    }

    const nextIndex = currentIndex + 1
    if (nextIndex < candidates.length) {
      setState({
        chainKey: activeChainKey,
        index: nextIndex,
        src: candidates[nextIndex],
        retriedCurrent: false,
      })
    }
  }

  return {
    src,
    handleError,
    isFallback: Boolean(
      src && candidates.length > 0 && src !== candidates[0]
    ),
  }
}
