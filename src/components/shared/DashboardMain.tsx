import type { ReactNode } from 'react'

/**
 * Contenedor principal del panel: ancho completo con margen máximo uniforme
 * en móvil y escritorio.
 */
export function DashboardMain({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
      {children}
    </main>
  )
}
