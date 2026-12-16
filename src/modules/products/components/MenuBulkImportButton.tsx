'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'

import { MenuBulkImportModal } from './MenuBulkImportModal'

export function MenuBulkImportButton() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-100 sm:w-auto sm:px-4 sm:text-sm"
      >
        <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
        Importar menú (IA)
      </button>
      {isOpen && <MenuBulkImportModal onClose={() => setIsOpen(false)} />}
    </>
  )
}
