import type { ReactNode } from 'react'

export type FloatingActionBarSize = 'lg' | 'xl'

const maxWidthClasses: Record<FloatingActionBarSize, string> = {
  lg: 'max-w-lg',
  xl: 'max-w-xl',
}

interface FloatingActionBarProps {
  size?: FloatingActionBarSize
  className?: string
  children: ReactNode
}

/**
 * Barra flotante inferior reutilizable para acciones del panel.
 * Libra `MobileNav` (+ safe-area) debajo de `lg:` y se centra respecto al
 * área principal junto al sidebar de 256px (`lg:left-64`) a partir de `1024px`.
 */
export function FloatingActionBar({
  size = 'xl',
  className = '',
  children,
}: FloatingActionBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-3 lg:bottom-6 lg:left-64 lg:right-0">
      <div
        className={`mx-auto w-full rounded-2xl border border-gray-800 bg-gray-900 text-white shadow-2xl ${maxWidthClasses[size]} ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
