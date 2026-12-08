'use client'

import { useState, useTransition } from 'react'
import { loginDemoAction } from '../app/actions/auth.actions'


type ActionResult = { error?: string } | undefined

export function useAuthForm<TInput>(
  submitAction: (data: TInput) => Promise<ActionResult>
) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isDemoPending, startDemoTransition] = useTransition()

  const handleSubmit = (data: TInput) => {
    setError(null)
    startTransition(async () => {
      try {
        const result = await submitAction(data)
        if (result?.error) {
          setError(result.error)
        }
      } catch (err) {
        // Next.js redirect() lanza un error interno NEXT_REDIRECT; lo dejamos propagar
        if (err instanceof Error && err.message === 'NEXT_REDIRECT') {
          throw err
        }
        setError('Ocurrió un error inesperado. Intenta de nuevo.')
      }
    })
  }

  const handleDemoLogin = () => {
    setError(null)
    startDemoTransition(async () => {
      try {
        const result = await loginDemoAction()
        if (result?.error) {
          setError(result.error)
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'NEXT_REDIRECT') {
          throw err
        }
        setError('No se pudo iniciar la sesión demo.')
      }
    })
  }

  return {
    error,
    setError,
    isPending,
    isDemoPending,
    handleSubmit,
    handleDemoLogin,
  }
}