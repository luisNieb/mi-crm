import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'


// Reemplaza esto con tu helper de sesión (Auth.js / Clerk / JWT propio)


import { GoogleGenAI, Type } from '@google/genai'
import { getCurrentUser } from '@/src/lib/auth'
import { ensureHex } from '@/src/lib/color-hex'
import { ParsedProduct } from '@/src/types/catalog'


const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const formData = await request.formData()
    const imageUrl = formData.get('imageUrl') as string | null
    const notes = (formData.get('notes') as string | null) || ''
    const audioFile = formData.get('audio') as File | null

    if (!imageUrl) {
      return NextResponse.json(
        { error: 'Falta la URL de la imagen procesada' },
        { status: 400 }
      )
    }

    // 1. Descargar la imagen de Cloudinary como buffer para enviarla inline a Gemini
    const imgResponse = await fetch(imageUrl)
    if (!imgResponse.ok) {
      throw new Error('No se pudo descargar la imagen desde Cloudinary')
    }
    const imgBuffer = Buffer.from(await imgResponse.arrayBuffer())
    const imgMimeType = imgResponse.headers.get('content-type') || 'image/jpeg'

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

    const prompt = `
Eres un asistente experto en catalogación de comercio mayorista y minorista en México.
Analiza la imagen del producto${audioFile ? ', escucha la nota de voz del comerciante' : ''} y toma en cuenta estas notas escritas: "${notes}".

Giro del negocio: ${user.store.businessType}.

Extrae y genera la ficha comercial del producto en español:
- name: Nombre comercial atractivo y claro del modelo (ej. "Conjunto Deportivo Licra Colombiana").
- description: Descripción breve y persuasiva (1 o 2 frases) destacando tela, corte o estilo visible.
- category: Categoría corta (ej. "Conjuntos", "Vestidos", "Calzado", "Blusas", "Accesorios").
- retailPrice: Precio de menudeo en pesos mexicanos (número entero). Si no se menciona, estima uno realista según el producto.
- wholesalePrice: Precio de mayoreo en pesos mexicanos (número entero). Si solo se menciona un precio, sugiere un mayoreo ~15-20% menor.
- variants: Lista de colores y tallas/medidas mencionadas. Si no se mencionan colores o tallas, infiere el color principal visible en la foto con tallas estándar ("S", "M", "L" o "Unitalla").
  Para cada color incluye "hex" con un hexadecimal aproximado al color real (ej. Rojo -> #DC2626). Si el comerciante menciona piezas disponibles, incluye "stock" numérico en cada talla.
`

    parts.push({ text: prompt })

    // 3. Llamada a Gemini 2.5 Flash con Structured Outputs (garantiza JSON puro)
    const response = await ai.models.generateContent({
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
          },
          required: [
            'name',
            'description',
            'category',
            'retailPrice',
            'wholesalePrice',
            'variants',
          ],
        },
      },
    })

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
    }

    return NextResponse.json({ product })
  } catch (error) {
    console.error('[AI_PARSE_PRODUCT_ERROR]:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Error al analizar el producto con Gemini',
      },
      { status: 500 }
    )
  }
}