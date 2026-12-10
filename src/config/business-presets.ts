import { BusinessType } from "../generated/prisma"


export interface BusinessPreset {
  type: BusinessType
  label: string
  description: string
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  defaultTrackStock: boolean
  defaultEnableOrderNotes: boolean
  orderNotesPlaceholder: string
  aiProductHint: string
}

export const BUSINESS_PRESETS: Record<BusinessType, BusinessPreset> = {
  CLOTHING: {
    type: 'CLOTHING',
    label: 'Ropa y Textil',
    description: 'Prendas, tejido de punto, corridas y precios de mayoreo.',
    option1Label: 'Color',
    option2Label: 'Talla',
    retailPriceLabel: 'Menudeo',
    wholesalePriceLabel: 'Mayoreo',
    defaultTrackStock: true,
    defaultEnableOrderNotes: false,
    orderNotesPlaceholder: 'Ej. Preferencia de envío o notas sobre tallas...',
    aiProductHint: 'Prenda de vestir con variantes de color y talla.',
  },
  FOOTWEAR: {
    type: 'FOOTWEAR',
    label: 'Zapatería y Calzado',
    description: 'Calzado por color y numeración, venta al detalle o por corrida.',
    option1Label: 'Color',
    option2Label: 'Número',
    retailPriceLabel: 'Menudeo',
    wholesalePriceLabel: 'Mayoreo',
    defaultTrackStock: true,
    defaultEnableOrderNotes: false,
    orderNotesPlaceholder: 'Ej. Notas sobre numeración o entrega...',
    aiProductHint: 'Calzado con variantes de color y número.',
  },
  FOOD: {
    type: 'FOOD',
    label: 'Cafetería y Alimentos',
    description: 'Bebidas, crepas, postres o comida para llevar y recoger.',
    option1Label: 'Base / Temperatura',
    option2Label: 'Tamaño / Extra',
    retailPriceLabel: 'Individual',
    wholesalePriceLabel: 'Combo / Paquete',
    defaultTrackStock: false,
    defaultEnableOrderNotes: true,
    orderNotesPlaceholder: 'Ej. Paso en 20 min, leche deslactosada, sin cebolla...',
    aiProductHint: 'Alimento o bebida preparada con variantes de tamaño, sabor o temperatura.',
  },
  BEAUTY: {
    type: 'BEAUTY',
    label: 'Cosméticos y Skincare',
    description: 'Maquillaje, perfumes y cuidado personal por tono o presentación.',
    option1Label: 'Tono / Aroma',
    option2Label: 'Presentación',
    retailPriceLabel: 'Público',
    wholesalePriceLabel: 'Distribuidor',
    defaultTrackStock: true,
    defaultEnableOrderNotes: false,
    orderNotesPlaceholder: 'Ej. Notas sobre tonos o empaque de regalo...',
    aiProductHint: 'Producto cosmético, fragancia o cuidado personal con tonos o mililitros.',
  },
  JEWELRY: {
    type: 'JEWELRY',
    label: 'Joyería y Accesorios',
    description: 'Bisutería, acero inoxidable, oro laminado y accesorios.',
    option1Label: 'Acabado / Color',
    option2Label: 'Medida / Largo',
    retailPriceLabel: 'Menudeo',
    wholesalePriceLabel: 'Mayoreo',
    defaultTrackStock: true,
    defaultEnableOrderNotes: false,
    orderNotesPlaceholder: 'Ej. Notas sobre empaque o grabado...',
    aiProductHint: 'Artículo de joyería o accesorio con variantes de acabado o medida.',
  },
  GENERAL: {
    type: 'GENERAL',
    label: 'Comercio General',
    description: 'Regalos, papelería, electrónica ligera o artículos varios.',
    option1Label: 'Modelo / Color',
    option2Label: 'Variante',
    retailPriceLabel: 'Unitario',
    wholesalePriceLabel: 'Por volumen',
    defaultTrackStock: true,
    defaultEnableOrderNotes: true,
    orderNotesPlaceholder: 'Ej. Instrucciones especiales para tu pedido...',
    aiProductHint: 'Producto comercial general con variantes opcionales.',
  },
}

export function getBusinessPreset(type?: BusinessType | null): BusinessPreset {
  return BUSINESS_PRESETS[type ?? 'CLOTHING'] ?? BUSINESS_PRESETS.CLOTHING
}