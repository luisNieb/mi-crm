import { NextResponse } from 'next/server'


// Reemplaza esto con tu helper de sesión (Auth.js / Clerk / JWT propio)


import { GoogleGenAI, Type } from '@google/genai'
import { getCurrentUser } from '@/src/lib/auth'
import { ensureHex } from '@/src/lib/color-hex'
import { ParsedProduct } from '@/src/types/catalog'
import { getBusinessPreset } from '@/src/config/business-presets'
import { formatAiErrorMessage, withGeminiRetry } from '@/src/lib/ai-errors'
import { buildCleanCloudinaryImageUrl } from '@/src/lib/cloudinary'


const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const formData = await request.formData()
    const imageUrl = formData.get('imageUrl') as string | null
    const originalImage = formData.get('originalImage') as string | null
    const imageField = formData.get('image')
    const uploadedImage =
      imageField &&
      typeof imageField !== 'string' &&
      typeof imageField.arrayBuffer === 'function'
        ? imageField
        : null
    const notes = (formData.get('notes') as string | null) || ''
    const audioFile = formData.get('audio') as File | null

    if (!uploadedImage && !imageUrl && !originalImage) {
      return NextResponse.json(
        { error: 'Falta la imagen para analizar' },
        { status: 400 }
      )
    }

    let imgBuffer: Buffer
    let imgMimeType: string

    if (uploadedImage) {
      // La imagen ya viene pre-redimensionada en el cliente (WebP <= 1000 px),
      // lista para analizarse en paralelo con la remoción de fondo local.
      imgBuffer = Buffer.from(await uploadedImage.arrayBuffer())
      imgMimeType = uploadedImage.type || 'image/webp'
    } else {
      // Compatibilidad: descarga la imagen limpia de Cloudinary usando solo
      // transformaciones gratuitas.
      const sourceImageUrl = originalImage || imageUrl || ''
      const cleanImageUrl =
        buildCleanCloudinaryImageUrl(sourceImageUrl, 1200) || sourceImageUrl

      const imgResponse = await fetch(cleanImageUrl)
      if (!imgResponse.ok) {
        const cloudinaryError = imgResponse.headers.get('x-cld-error')
        console.error('[AI_PARSE_PRODUCT_IMAGE_FETCH_ERROR]', {
          imageUrl: cleanImageUrl,
          sourceImageUrl,
          status: imgResponse.status,
          statusText: imgResponse.statusText,
          cloudinaryError,
        })
        throw new Error(
          `No se pudo descargar la imagen desde Cloudinary (status ${imgResponse.status}${
            cloudinaryError ? `: ${cloudinaryError}` : ''
          })`
        )
      }
      imgBuffer = Buffer.from(await imgResponse.arrayBuffer())
      imgMimeType = imgResponse.headers.get('content-type') || 'image/jpeg'
    }

    const parts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
    > = [
      {
        inlineData: {
          data: imgBuffer.toString('base64'),
          mimeType: imgMimeType,
        },
      },
    ]

    // 2. Si el usuario grabó nota de voz, adjuntarla también como inlineData
    if (audioFile && audioFile.size > 0) {
      const audioBuffer = Buffer.from(await audioFile.arrayBuffer())
      parts.push({
        inlineData: {
          data: audioBuffer.toString('base64'),
          mimeType: audioFile.type || 'audio/webm',
        },
      })
    }

    const preset = getBusinessPreset(user.store.businessType)
    const opt1 = user.store.option1Label || preset.option1Label
    const opt2 = user.store.option2Label || preset.option2Label
    const retailLabel = user.store.retailPriceLabel || preset.retailPriceLabel
    const wholesaleLabel = user.store.wholesalePriceLabel || preset.wholesalePriceLabel

    const prompt = `
Eres un asistente experto en catalogación comercial en México.
Analiza la imagen del producto${audioFile ? ', escucha la nota de voz del comerciante' : ''} y toma en cuenta estas notas escritas: "${notes}".

Giro del negocio: ${preset.label} (${user.store.businessType}) — ${preset.aiProductHint}
Etiqueta de variante 1 (${opt1}) -> guárdala en el campo "color" del JSON.
Etiqueta de variante 2 (${opt2}) -> guárdala en el campo "size" del JSON.
Etiqueta de precio base: "${retailLabel}".
Etiqueta de precio por volumen/paquete: "${wholesaleLabel}".

Extrae y genera la ficha comercial del producto en español:
- name: Nombre comercial atractivo y claro del producto acorde al giro "${preset.label}".
- description: Descripción breve y persuasiva (1 o 2 frases) destacando sus características principales visibles o mencionadas.
- category: Categoría corta acorde al giro (ej. en alimentos: "Bebidas Frías", "Frappés", "Crepas Dulces", "Postres"; en ropa: "Conjuntos", "Vestidos", "Blusas"; en belleza: "Skincare", "Labiales", "Perfumes").
- retailPrice: Precio "${retailLabel}" en pesos mexicanos (número entero). Si no se menciona, estima uno realista según el producto y giro.
- wholesalePrice: Precio "${wholesaleLabel}" en pesos mexicanos (número entero). Si el comerciante menciona un precio por paquete/combo/mayoreo úsalo; si solo menciona un precio en un giro de alimentos/cafetería donde no aplique precio por volumen, pon 0; en otros giros sugiere ~15-20% menor.
- variants: Lista de opciones para "${opt1}" (campo "color") y "${opt2}" (campo "size").
  * Si el comerciante menciona variantes en voz o notas (ej. "Caliente y Frío en 12 oz y 16 oz" o "Negro y Blanco en S, M, L"), respétalas exactamente.
  * Si no menciona variantes, infiere una opción lógica para el giro (ej. en alimentos/bebidas: color = "Estándar" o sabor principal, size = "Individual" o "16 oz"; en ropa: color visible y tallas "S", "M", "L").
  * Para cada elemento en "variants" incluye "hex" con un hexadecimal aproximado al tono visible (ej. Café/Moka -> #4B2E2B, Fresa -> #E11D48, Rojo -> #DC2626). Si menciona existencias/porciones disponibles, incluye "stock" numérico.
- addons: Lista de extras o modificadores opcionales con costo adicional que el comerciante mencione (ej. "Extra queso +$15", "Extra pepperoni $20", "Orilla de queso +$25", "Leche deslactosada sin costo"). Si no menciona extras, devuelve [].
  * Cada extra lleva "name" y "price" (monto adicional en pesos; 0 si es gratuito) e "isAvailable" true.
  * Si un grupo de opciones del menú es claramente un extra opcional con costo, colócalo en "addons" en lugar de "variants".
`

    parts.push({ text: prompt })

    // 3. Llamada a Gemini 2.5 Flash con Structured Outputs (garantiza JSON puro)
    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: parts,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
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
              addons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    price: { type: Type.NUMBER },
                    isAvailable: { type: Type.BOOLEAN },
                  },
                  required: ['name', 'price'],
                },
              },
            },
            required: [
              'name',
              'description',
              'category',
              'retailPrice',
              'wholesalePrice',
              'variants',
              'addons',
            ],
          },
        },
      })
    )

    const rawText = response.text || ''
    // Limpieza defensiva en caso de espacios o bloques markdown residuales
    const cleanJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim()

    const parsed = JSON.parse(cleanJson) as ParsedProduct

    // Defensa: garantizamos hex en cada color aunque el modelo lo omita
    const product: ParsedProduct = {
      ...parsed,
      variants: (parsed.variants ?? []).map((variant) => ({
        ...variant,
        hex: ensureHex(variant.hex, variant.color),
      })),
      addons: (Array.isArray(parsed.addons) ? parsed.addons : [])
        .map((addon) => ({
          name: String(addon?.name ?? '').trim(),
          price: Math.max(0, Number(addon?.price) || 0),
          isAvailable: addon?.isAvailable !== false,
        }))
        .filter((addon) => addon.name.length > 0),
    }

    return NextResponse.json({ product })
  } catch (error) {
    console.error('[AI_PARSE_PRODUCT_ERROR]:', error)
    return NextResponse.json(
      { error: formatAiErrorMessage(error) },
      { status: 500 }
    )
  }
}