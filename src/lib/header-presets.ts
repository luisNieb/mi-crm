export interface HeaderPreset {
  id: string
  label: string
  categoryHint: string
  imageUrl?: string,
  overlayClass: string
  patternClass?: string
  patternStyle: React.CSSProperties
}

export const HEADER_PRESETS: HeaderPreset[] = [
  {
    id: 'solid',
    label: 'Color Sólido',
    categoryHint: 'Clásico',
    overlayClass: '',
    
    patternStyle: {},
  },
  {
    id: 'boutique-waves',
    label: 'Boutique Ondas',
    categoryHint: 'Ropa y Moda',
    overlayClass: 'bg-gradient-to-br from-black/15 via-transparent to-black/35',
    patternStyle: {
      backgroundImage: `radial-gradient(circle at 85% 20%, rgba(255,255,255,0.22) 0%, transparent 45%),
                        radial-gradient(circle at 15% 85%, rgba(255,255,255,0.16) 0%, transparent 40%)`,
    },
  },
  {
    id: 'urban-grid',
    label: 'Urbano & Street',
    categoryHint: 'Calzado y Tenis',
    overlayClass: 'bg-gradient-to-tr from-black/40 via-transparent to-white/10',
    patternStyle: {
      backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.09) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(255,255,255,0.09) 1px, transparent 1px)`,
      backgroundSize: '22px 22px',
    },
  },
  {
    id: 'luxury-silk',
    label: 'Elegante Diagonal',
    categoryHint: 'Joyería y Gala',
    overlayClass: 'bg-gradient-to-r from-black/35 via-black/10 to-black/30',
    patternStyle: {
      backgroundImage: `repeating-linear-gradient(
        -45deg,
        rgba(255, 255, 255, 0.08),
        rgba(255, 255, 255, 0.08) 10px,
        transparent 10px,
        transparent 22px
      )`,
    },
  },
  {
    id: 'spotlight-glow',
    label: 'Vitrina Luminosa',
    categoryHint: 'Todo Giro',
    overlayClass: 'bg-gradient-to-b from-white/10 to-black/35',
    patternStyle: {
      backgroundImage: `radial-gradient(ellipse at top center, rgba(255,255,255,0.32) 0%, transparent 65%)`,
    },
  },

  // --- Animados con Color de Marca ---
  {
    id: 'animated-shimmer',
    label: 'Destello Vitrina ✨',
    categoryHint: 'Animado',
    patternClass: 'animate-header-shimmer',
    overlayClass: 'bg-gradient-to-b from-transparent to-black/25',
    patternStyle: {},
  },
  {
    id: 'animated-grid',
    label: 'Grid Dinámico ✨',
    categoryHint: 'Animado · Urbano',
    patternClass: 'animate-header-drift',
    overlayClass: 'bg-gradient-to-tr from-black/40 via-transparent to-white/10',
    patternStyle: {
      backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.11) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(255,255,255,0.11) 1px, transparent 1px)`,
      backgroundSize: '22px 22px',
    },
  },
  {
    id: 'animated-aurora',
    label: 'Aurora Suave ✨',
    categoryHint: 'Animado · Glow',
    patternClass: 'animate-header-glow',
    overlayClass: 'bg-gradient-to-t from-black/30 via-transparent to-transparent',
    patternStyle: {
      backgroundImage: `radial-gradient(circle at 25% 30%, rgba(255,255,255,0.28) 0%, transparent 50%),
                        radial-gradient(circle at 80% 70%, rgba(255,255,255,0.22) 0%, transparent 45%)`,
    },
  },
]

export function getHeaderPreset(id: string | null | undefined): HeaderPreset {
  return HEADER_PRESETS.find((p) => p.id === id) || HEADER_PRESETS[0]
}