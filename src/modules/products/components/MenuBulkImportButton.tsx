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
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs font-bold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-50 sm:px-4 sm:text-sm"
      >
        <Sparkles className="h-4 w-4" aria-hidden />
        Importar desde menú (IA)
      </button>
      {isOpen && <MenuBulkImportModal onClose={() => setIsOpen(false)} />}
    </>
  )
}
