'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/**
 * Contenedor principal del panel. El punto de venta aprovecha el ancho completo
 * en escritorio (split-view catálogo + ticket); el resto de las vistas conserva
 * la columna móvil original.
 */
export function DashboardMain({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const isPos = pathname === '/vender' || pathname.startsWith('/vender/')

  return (
    <main
      className={
        isPos
          ? 'mx-auto w-full max-w-lg px-4 pt-4 lg:max-w-7xl lg:px-6'
          : 'mx-auto max-w-lg px-4 pt-4'
      }
    >
      {children}
    </main>
  )
}
