import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI, Type } from '@google/genai'
import { z } from 'zod'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { formatAiErrorMessage, withGeminiRetry } from '@/src/lib/ai-errors'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

const BulkPlanSchema = z.object({
  summary: z.string(),
  operation: z.enum(['PRICE_DELTA', 'PRICE_PERCENTAGE', 'SET_ACTIVE', 'SET_INACTIVE']),
  value: z.number().optional(),
  matchedProductIds: z.array(z.string()),
})

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const formData = await req.formData()
    const audioFile = formData.get('audio') as File | null
    const textCommand = (formData.get('command') as string | null) || ''

    if (!audioFile && !textCommand.trim()) {
      return NextResponse.json(
        { error: 'Envía un audio o texto con la instrucción' },
        { status: 400 }
      )
    }

    // Obtenemos el catálogo ligero de la tienda para que Gemini identifique los IDs exactos
    const products = await prisma.product.findMany({
      where: { storeId: user.store.id, isInternalSupply: false },
      select: {
        id: true,
        name: true,
        category: true,
        retailPrice: true,
        wholesalePrice: true,
        isActive: true,
      },
    })

    if (products.length === 0) {
      return NextResponse.json(
        { error: 'Aún no tienes productos en tu catálogo' },
        { status: 400 }
      )
    }

    const catalogContext = products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category || 'Sin categoría',
      retailPrice: Number(p.retailPrice),
      wholesalePrice: Number(p.wholesalePrice),
      isActive: p.isActive,
    }))

    const prompt = `Eres un asistente de gestión de inventario para comercios en México.
Analiza la instrucción del dueño del negocio y determina qué productos del catálogo actual deben modificarse.

Catálogo actual (JSON):
${JSON.stringify(catalogContext)}

Instrucción adicional en texto (si existe): "${textCommand}"

Reglas:
- Si pide subir o bajar una cantidad fija en pesos (ej. "sube 20 pesos", "baja 15 pesos"), usa operation: "PRICE_DELTA" y value positivo o negativo (ej. 20 o -15).
- Si pide descuento o aumento en porcentaje (ej. "10% de descuento", "aumenta 5%"), usa operation: "PRICE_PERCENTAGE" y value positivo o negativo (ej. -10 o 5).
- Si pide ocultar, pausar o marcar agotados ciertos modelos, usa operation: "SET_INACTIVE".
- Si pide volver a activar o publicar ciertos modelos, usa operation: "SET_ACTIVE".
- En matchedProductIds devuelve únicamente los "id" exactos del catálogo que coincidan con la petición (o todos si dice "a todo el catálogo" / "a todos").
- En summary redacta en español claro y breve qué cambio se aplicará y a cuántos modelos.`

    const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [
      prompt,
    ]

    if (audioFile) {
      const arrayBuffer = await audioFile.arrayBuffer()
      const base64Audio = Buffer.from(arrayBuffer).toString('base64')
      contents.push({
        inlineData: {
          data: base64Audio,
          mimeType: audioFile.type || 'audio/webm',
        },
      })
    }

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              operation: {
                type: Type.STRING,
                enum: ['PRICE_DELTA', 'PRICE_PERCENTAGE', 'SET_ACTIVE', 'SET_INACTIVE'],
              },
              value: { type: Type.NUMBER },
              matchedProductIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'operation', 'matchedProductIds'],
          },
        },
      })
    )

    const rawJson = JSON.parse(response.text || '{}')
    const validatedPlan = BulkPlanSchema.parse(rawJson)

    return NextResponse.json({
      plan: validatedPlan,
      affectedCount: validatedPlan.matchedProductIds.length,
    })
  } catch (error) {
    console.error('Error en bulk-command AI:', error)
    return NextResponse.json(
      { error: formatAiErrorMessage(error) },
      { status: 500 }
    )
  }
}