import { GoogleGenAI, Type, Schema } from '@google/genai'
import { BusinessType } from '../generated/prisma'
import { ParsedProduct, ParsedProductSchema } from '../types/catalog'
import { ensureHex } from './color-hex'
import { withGeminiRetry } from './ai-errors'



const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

const BUSINESS_CONTEXT: Record<BusinessType, string> = {
  CLOTHING: `El comercio es una tienda/fabricante de ROPA en México. 
  - Interpreta tallas comunes como CH/S, M, G/L, XG/XL o Unitalla.
  - Si dicen "corrida completa", suele ser S, M, L.`,
  FOOTWEAR: `El comercio es una ZAPATERÍA en México. 
  - Las tallas son números de calzado mexicano (ej. "del 2 al 6" significa 22, 23, 24, 25, 26; "con medios" incluye 22.5, 23.5, etc.).`,
  JEWELRY: `El comercio es una JOYERÍA / BISUTERÍA. 
  - En "color" coloca el material o acabado (ej. "Oro laminado 18k", "Plata .925", "Acero inoxidable", "Dorado").
  - En "size" coloca la medida (ej. "45 cm", "Ajustable") o "Único" si no aplica medida (como aretes).`,
  FOOD: `El comercio es una CAFETERÍA / NEGOCIO DE ALIMENTOS para llevar en México.
  - En "color" coloca la base, sabor o temperatura (ej. "Caliente", "Fría", "Americano", "Moca").
  - En "size" coloca el tamaño o extra (ej. "Chico", "Mediano", "Grande", "Con leche deslactosada") o "Único" si no aplica.`,
  BEAUTY: `El comercio vende COSMÉTICOS, SKINCARE o PERFUMES.
  - En "color" coloca el tono, aroma o acabado (ej. "Beige claro", "Vainilla", "Mate").
  - En "size" coloca la presentación o mililitros (ej. "30 ml", "50 ml") o "Único" si no aplica.`,
  GENERAL: `El comercio vende artículos generales. Adapta color/estilo y talla/presentación según lo que describa el usuario.`,
}

// Esquema nativo de Gemini para garantizar 100% cumplimiento de estructura JSON
const geminiProductResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    description: { type: Type.STRING },
    category: { type: Type.STRING },
    retailPrice: { type: Type.NUMBER },
    wholesalePrice: { type: Type.NUMBER },
    variants: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          color: { type: Type.STRING },
          hex: {
            type: Type.STRING,
            description: 'Color del acabado en hexadecimal, ej. #111827',
          },
          sizes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                size: { type: Type.STRING },
                available: { type: Type.BOOLEAN },
                stock: {
                  type: Type.INTEGER,
                  description: 'Piezas disponibles si el vendedor menciona cantidad',
                },
              },
              required: ['size', 'available'],
            },
          },
        },
        required: ['color', 'hex', 'sizes'],
      },
    },
  },
  required: ['name', 'description', 'category', 'retailPrice', 'wholesalePrice', 'variants'],
}

interface ParseProductInput {
  businessType: BusinessType
  textNote?: string
  audioBase64?: string
  audioMimeType?: string // ej. "audio/webm" o "audio/mp4" (Safari/iOS)
  imageUrl?: string      // URL ya subida a Cloudinary para apoyo visual
}

export async function extractProductWithAI(input: ParseProductInput): Promise<ParsedProduct> {
  const systemInstruction = `
Eres un asistente experto en catalogación comercial en México.
Tu tarea es extraer los datos de un producto a partir de una nota de voz, texto y/o fotografía del artículo.

CONTEXTO DEL NEGOCIO:
${BUSINESS_CONTEXT[input.businessType]}

REGLAS ESTRICTAS:
1. Si el usuario menciona colores y tallas generales (ej. "negro y rojo en chica, mediana y grande"), genera la matriz cruzada completa: ambos colores con las 3 tallas cada uno en available: true.
2. Si el usuario no menciona ningún color pero envías la imagen, deduce el color principal visible en la foto. Si no hay foto ni mención, usa "Único".
3. Si el usuario no menciona tallas/medidas, usa ["Unitalla"] (en ropa) o ["Único"] (en joyería/general).
4. Si solo menciona un precio (ej. "cuesta 250"), asigna 250 tanto a retailPrice como a wholesalePrice.
5. Mantén un tono comercial limpio y profesional en español de México, sin inventar características técnicas que no se vean o mencionen.
6. Para cada color/acabado incluye su campo "hex" con un color hexadecimal aproximado (ej. Negro -> #111827). Si el vendedor menciona cantidad de piezas, agrega "stock" numérico a esa talla.
`

  const contents: Array<Record<string, unknown>> = []

  // 1. Si viene imagen desde Cloudinary, la descargamos ligera para que Gemini vea el producto
  if (input.imageUrl) {
    const imgRes = await fetch(input.imageUrl)
    if (imgRes.ok) {
      const arrayBuffer = await imgRes.arrayBuffer()
      const base64Image = Buffer.from(arrayBuffer).toString('base64')
      contents.push({
        inlineData: {
          data: base64Image,
          mimeType: imgRes.headers.get('content-type') || 'image/jpeg',
        },
      })
    }
  }

  // 2. Si viene nota de voz grabada desde el celular
  if (input.audioBase64 && input.audioMimeType) {
    contents.push({
      inlineData: {
        data: input.audioBase64,
        mimeType: input.audioMimeType,
      },
    })
  }

  // 3. Texto adicional o instrucción disparadora
  contents.push({
    text: input.textNote?.trim()
      ? `Datos dictados/escritos por el vendedor: "${input.textNote}"`
      : 'Extrae la información del producto a partir del audio y/o imagen adjunta.',
  })

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: geminiProductResponseSchema,
        temperature: 0.1, // Baja temperatura para máxima precisión en precios y tallas
      },
    })
  )

  if (!response.text) {
    throw new Error('Gemini no devolvió contenido.')
  }

  // Validación final con Zod antes de regresar al frontend
  const rawJson = JSON.parse(response.text) as Record<string, unknown>
  const rawVariants = Array.isArray(rawJson.variants) ? rawJson.variants : []

  // Rellenamos el hex por si el modelo no lo devolvió
  const normalizedVariants = rawVariants.map((variant) => {
    const entry = variant as Record<string, unknown>
    const color = typeof entry.color === 'string' ? entry.color : 'Único'
    return {
      ...entry,
      color,
      hex: ensureHex(typeof entry.hex === 'string' ? entry.hex : null, color),
    }
  })

  return ParsedProductSchema.parse({
    ...rawJson,
    variants: normalizedVariants,
  })
}