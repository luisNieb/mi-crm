'use client'

import { useEffect, useRef, type ReactNode } from 'react'

export type ResponsiveModalSize = 'sm' | 'md' | 'lg'

const sizeClasses: Record<ResponsiveModalSize, string> = {
  sm: 'sm:max-w-sm md:max-w-sm',
  md: 'sm:max-w-md md:max-w-md',
  lg: 'sm:max-w-lg md:max-w-lg',
}

interface ResponsiveModalProps {
  onClose: () => void
  /** Evita cerrar con Escape o clic en el fondo mientras hay una operación activa. */
  preventClose?: boolean
  /** ID del encabezado visible que nombra el diálogo (`aria-labelledby`). */
  ariaLabelledBy?: string
  /** Etiqueta accesible cuando no se usa `ariaLabelledBy`. */
  ariaLabel?: string
  size?: ResponsiveModalSize
  /** Aplica padding interno estándar (`p-5`). Desactívalo si el contenido gestiona su propio padding. */
  padded?: boolean
  /** Clases extra para el contenedor del diálogo. */
  panelClassName?: string
  /** Clases extra para el backdrop (por ejemplo, `z-[95]`). */
  backdropClassName?: string
  children: ReactNode
}

/**
 * Contenedor modal reutilizable: hoja inferior en móvil (`rounded-t-3xl`)
 * que se centra como diálogo en tablet y escritorio (`sm:`/`md:`), con cierre
 * por Escape, retorno de foco y scroll seguro en `90dvh`.
 */
export function ResponsiveModal({
  onClose,
  preventClose = false,
  ariaLabelledBy,
  ariaLabel,
  size = 'md',
  padded = true,
  panelClassName = '',
  backdropClassName = '',
  children,
}: ResponsiveModalProps) {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    return () => {
      if (opener && opener.isConnected) {
        opener.focus()
      }
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !preventClose) {
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [preventClose])

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4 ${backdropClassName}`}
      onClick={(event) => {
        if (event.target === event.currentTarget && !preventClose) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabelledBy}
        aria-label={ariaLabel}
        className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface-elevated shadow-2xl sm:rounded-3xl md:rounded-3xl ${
          padded ? 'p-5' : ''
        } ${sizeClasses[size]} ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  )
}
