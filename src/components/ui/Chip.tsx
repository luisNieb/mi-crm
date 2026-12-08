'use client'

interface ChipProps {
  label: string
  active?: boolean
  strikethrough?: boolean
  onClick?: () => void
  size?: 'sm' | 'md'
}

export function Chip({
  label,
  active = false,
  strikethrough = false,
  onClick,
  size = 'md',
}: ChipProps) {
  const sizeClass = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-10 px-3.5 text-sm'

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex max-w-full items-center justify-center rounded-lg border font-medium transition-all active:scale-95 cursor-pointer select-none ${sizeClass} ${
        active
          ? 'border-gray-900 bg-gray-900 text-white'
          : strikethrough
          ? 'border-gray-200 bg-gray-100 text-gray-400 line-through'
          : 'border-gray-300 bg-white text-gray-800 hover:border-gray-400'
      }`}
    >
      <span className="truncate">{label}</span>
    </button>
  )
}