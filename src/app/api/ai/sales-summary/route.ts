import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI } from '@google/genai'
import { getCurrentUser } from '@/src/lib/auth'
import { hasAnyPermission } from '@/src/lib/permissions'

import { getStoreSalesSnapshot } from '@/src/modules/analytics-ai/analytics.query'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { getBusinessPreset } from '@/src/config/business-presets'
import { formatAiErrorMessage, withGeminiRetry } from '@/src/lib/ai-errors'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
    }
    if (!hasAnyPermission(user, ['dashboard', 'sales'])) {
      return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
    }

    const { store } = await assertStoreOperational(user.store.id)

    const formData = await req.formData()
    const questionText = (formData.get('question') as string | null)?.trim() || ''
    const audioFile = formData.get('audio') as File | null

    if (!questionText && (!audioFile || audioFile.size === 0)) {
      return NextResponse.json(
        { error: 'Escribe una pregunta o graba una nota de voz.' },
        { status: 400 }
      )
    }

    // 1. Obtener snapshot real de ventas e inventario desde Neon
    const snapshot = await getStoreSalesSnapshot(store.id)

    // 2. Preparar contenido multimodal (datos reales + pregunta o audio)
    const parts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
    > = [
      {
        text: `DATOS REALES DE LA TIENDA (JSON):\n${JSON.stringify(snapshot, null, 2)}`,
      },
    ]

    if (audioFile && audioFile.size > 0) {
      const arrayBuffer = await audioFile.arrayBuffer()
      const base64Audio = Buffer.from(arrayBuffer).toString('base64')
      parts.push({
        inlineData: {
          data: base64Audio,
          mimeType: audioFile.type || 'audio/webm',
        },
      })
    }

    if (questionText) {
      parts.push({
        text: `PREGUNTA DEL COMERCIANTE: "${questionText}"`,
      })
    } else {
      parts.push({
        text: 'Responde directamente a la consulta del audio del comerciante usando los datos reales de la tienda.',
      })
    }

    const preset = getBusinessPreset(store.businessType)

    const systemInstruction = [
      `Eres el analista comercial de Catálogo Exprés IA para un negocio de "${preset.label}" en México.`,
      'Responde en español claro, directo y accionable (máximo 140 palabras), usando viñetas cortas cuando ayude a leer rápido y vocabulario acorde al giro del negocio.',
      'REGLA ESTRICTA: Usa EXCLUSIVAMENTE las cifras del JSON de datos reales proporcionado. Nunca inventes ventas, fechas ni montos.',
      'Los pedidos en pendingOrders o preparingOrders NO son ingresos: solo completedLast30Days representa ventas realizadas. Si te preguntan por comandas en cocina, usa preparingOrders y aclara que aún no se contabilizan.',
      'Las fechas de dailyBreakdown y today.date están en hora de México (America/Mexico_City). Para "hoy" usa today; generatedAt está en UTC y no debe tomarse como fecha operativa.',
      'Si el comerciante pregunta por un rango específico (ej. "últimos 5 días"), filtra y suma únicamente las fechas correspondientes de dailyBreakdown tomando today.date como referencia.',
      'Formatea las cantidades de dinero en pesos mexicanos (ej. $4,250 MXN).',
    ].join(' ')

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction,
          temperature: 0.2,
        },
      })
    )

    const answer =
      response.text?.trim() ||
      'No pude generar el resumen en este momento. Intenta de nuevo.'

    return NextResponse.json({
      answer,
      snapshot,
    })
  } catch (err) {
    return NextResponse.json(
      { error: formatAiErrorMessage(err) },
      { status: 500 }
    )
  }
}