import { GoogleGenAI, Type, type Schema } from '@google/genai'

import { withGeminiRetry } from '@/src/lib/ai-errors'
import type { BusinessType } from '@/src/generated/prisma'
import { getBusinessPreset } from '@/src/config/business-presets'

import {
  ExtractedMenuSchema,
  type ExtractedMenu,
  type MenuImagePayload,
} from './menu-import.schema'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

export class MenuImportFormatError extends Error {
  constructor() {
    super(
      'La IA no devolvió un menú válido. Intenta de nuevo o usa fotos más claras.'
    )
    this.name = 'MenuImportFormatError'
  }
}

const geminiMenuResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    categories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                description: { type: Type.STRING, nullable: true },
                price: { type: Type.NUMBER },
                variants: {
                  type: Type.ARRAY,
                  nullable: true,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      groupName: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            name: { type: Type.STRING },
                            priceDelta: { type: Type.NUMBER, nullable: true },
                          },
                          required: ['name'],
                        },
                      },
                    },
                    required: ['groupName', 'options'],
                  },
                },
                addons: {
                  type: Type.ARRAY,
                  nullable: true,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      price: { type: Type.NUMBER, nullable: true },
                    },
                    required: ['name'],
                  },
                },
              },
              required: ['name', 'description', 'price'],
            },
          },
        },
        required: ['name', 'items'],
      },
    },
  },
  required: ['categories'],
}

interface ExtractMenuInput {
  images: MenuImagePayload[]
  storeName: string
  businessType: BusinessType
}

export async function extractMenuFromImages({
  images,
  storeName,
  businessType,
}: ExtractMenuInput): Promise<ExtractedMenu> {
  const preset = getBusinessPreset(businessType)
  const systemInstruction = `
Eres un asistente experto en digitalizar menús y cartas de negocios de alimentos en México.
Analiza las ${images.length} foto(s) de menú adjuntas, que pueden ser páginas distintas del mismo menú.
Extrae TODAS las categorías y platillos legibles en español de México y devuelve únicamente el JSON solicitado.

REGLAS ESTRICTAS:
1. Agrupa por categorías en el orden en que aparecen en el menú (ej. "Bebidas", "Desayunos", "Postres"). No inventes categorías vacías.
2. Conserva el nombre de cada platillo tal como aparece, corrigiendo solo errores mínimos de lectura. No dupliques platillos que se repitan entre fotos.
3. "price" es el precio base del platillo en pesos mexicanos, como número sin símbolo de moneda, comas ni texto.
   - Si el platillo muestra varias presentaciones con precios distintos, usa el precio de la presentación base y modela las diferencias en "variants" con "priceDelta".
   - Si no hay precio legible para un platillo, omítelo.
4. "description" es opcional: incluye una descripción breve solo si el menú trae ingredientes o detalles del platillo. No inventes características; si no hay descripción usa null.
5. "variants" solo se usa cuando el menú liste opciones reales del platillo que cambian su presentación o receta base (tamaño, sabor, tipo de preparación, término, etc.). No agregues variantes si el platillo no las tiene.
   - Cada grupo lleva "groupName" (ej. "Tamaño", "Sabor") y "options".
   - Cada opción lleva "name" y "priceDelta" (aumento en pesos respecto al precio base; 0 si cuesta lo mismo). Si un tamaño/opción tiene un precio absoluto, calcula priceDelta = precio_opción - price.
   - No repitas el nombre del grupo dentro del nombre de cada opción.
6. "addons" detecta TODOS los extras / modificadores opcionales con costo adicional que el menú asocie al platillo o a una sección general del menú (ej. "Ingredientes extra +$15", "Extra pepperoni $15", "Salsas extra $10", "Orilla de queso +$20", "Leche deslactosada").
   - Cada extra lleva "name" (sin el signo + ni el precio) y "price" (monto adicional en pesos; 0 si el menú indica que es sin costo).
   - Si un extra aparece en una sección de "Extras" o "Agrega..." aplicable a varios platillos de la categoría, inclúyelo en cada platillo correspondiente.
   - No coloques extras en "variants": van separados en "addons". Si el platillo no tiene extras, usa [].
7. Si una foto está borrosa o cortada, incluye solo lo que se alcance a leer con confianza. Prefiere omitir antes que inventar platillos o precios.
8. No incluyas notas, leyendas publicitarias, propinas ni textos que no sean platillos o categorías.
`.trim()

  const contents: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = images.map((image) => ({
    inlineData: {
      data: image.base64,
      mimeType: image.mimeType,
    },
  }))

  contents.push({
    text: `Negocio: ${storeName} (${preset.label}). Extrae el menú completo de las fotos adjuntas.`,
  })

  const response = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: geminiMenuResponseSchema,
        temperature: 0.1,
      },
    })
  )

  if (!response.text) {
    throw new MenuImportFormatError()
  }

  const cleanJson = response.text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()

  let rawJson: unknown
  try {
    rawJson = JSON.parse(cleanJson)
  } catch {
    throw new MenuImportFormatError()
  }

  const parsed = ExtractedMenuSchema.safeParse(rawJson)
  if (!parsed.success) {
    throw new MenuImportFormatError()
  }

  return parsed.data
}
