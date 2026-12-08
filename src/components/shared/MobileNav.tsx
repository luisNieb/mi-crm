'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

interface MobileNavProps {
  storeSlug: string
  pendingOrdersCount: number
}

export function MobileNav({ storeSlug , pendingOrdersCount }: MobileNavProps) {
  const pathname = usePathname()
  const [copied, setCopied] = useState(false)

  const handleCopyLink = async () => {
    const publicUrl = `${window.location.origin}/${storeSlug}`
    await navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur-md pb-safe">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-2">
        <Link
          href="/inventario"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 text-xs font-medium transition-colors ${
            pathname === '/inventario' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">📦</span>
          <span>Inventario</span>
        </Link>

        <Link
          href="/nuevo"
          className="-mt-5 flex h-14 items-center gap-1.5 rounded-full bg-gray-900 px-5 text-sm font-semibold text-white shadow-lg active:scale-95 transition-transform"
        >
          <span className="text-lg leading-none">+</span>
          <span>Subir IA</span>
        </Link>

        <button
          type="button"
          onClick={handleCopyLink}
          className="flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          <span className="text-lg leading-none">{copied ? '✅' : '🔗'}</span>
          <span>{copied ? '¡Copiado!' : 'Mi Link'}</span>
        </button>

        <Link
          href="/configuracion"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 text-xs font-medium transition-colors ${
            pathname === '/configuracion' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">⚙️</span>
          <span>Ajustes</span>
        </Link>

         <Link
          href="/ventas"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 text-xs font-medium transition-colors ${
            pathname === '/ventas' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">⚙️</span>
          <span>Ventas {pendingOrdersCount}</span>
        </Link>


      </div>
    </nav>
  )
}