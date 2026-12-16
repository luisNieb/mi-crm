import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI, Type } from '@google/genai'
import { z } from 'zod'
import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'

import { ColorVariant } from '@/src/types/catalog'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { getBusinessPreset } from '@/src/config/business-presets'
import { formatAiErrorMessage, withGeminiRetry } from '@/src/lib/ai-errors'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

const RequestSchema = z.object({
  productId: z.string().min(1),
})

export const GeneratedCopySchema = z.object({
  whatsappStatus: z
    .string()
    .describe(
      'Texto corto e impactante (máximo 220 caracteres) para Estado de WhatsApp con emojis y llamado a pedir.'
    ),
  whatsappBroadcast: z
    .string()
    .describe(
      'Mensaje listo para lista de difusión o grupo de WhatsApp detallando colores, tallas disponibles, precio menudeo/mayoreo y el link del catálogo.'
    ),
  instagramCaption: z
    .string()
    .describe(
      'Descripción atractiva para publicación o historia de Instagram con 4 a 6 hashtags relevantes en español.'
    ),
})

export type GeneratedCopy = z.infer<typeof GeneratedCopySchema>

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
    }

    const { store } = await assertStoreOperational(user.store.id)

    const body = await req.json()
    const parsed = RequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Producto inválido.' },
        { status: 400 }
      )
    }

    const product = await prisma.product.findFirst({
      where: {
        id: parsed.data.productId,
        storeId: store.id,
        isInternalSupply: false,
      },
      select: {
        name: true,
        description: true,
        category: true,
        retailPrice: true,
        wholesalePrice: true,
        variants: true,
      },
    })

    if (!product) {
      return NextResponse.json(
        { error: 'Producto no encontrado.' },
        { status: 404 }
      )
    }

    const variants = (
      Array.isArray(product.variants) ? product.variants : []
    ) as ColorVariant[]

    const preset = getBusinessPreset(store.businessType)
    const opt1 = store.option1Label || preset.option1Label
    const opt2 = store.option2Label || preset.option2Label
    const retailLabel = store.retailPriceLabel || preset.retailPriceLabel
    const wholesaleLabel = store.wholesalePriceLabel || preset.wholesalePriceLabel
    const retailNum = Number(product.retailPrice)
    const wholesaleNum = Number(product.wholesalePrice)

    const availableSummary = variants
      .map((v) => {
        const activeSizes = v.sizes
          .filter((s) => s.available)
          .map((s) => s.size)
        return activeSizes.length > 0
          ? `${v.color} (${opt2.toLowerCase()}: ${activeSizes.join(', ')})`
          : null
      })
      .filter(Boolean)
      .join(' | ')

    const origin = req.nextUrl.origin
    const catalogUrl = `${origin}/${store.slug}`

    const prompt = [
      `Negocio: ${store.name}`,
      `Giro: ${preset.label} (${store.businessType})`,
      `Link del catálogo: ${catalogUrl}`,
      `Producto: ${product.name}`,
      product.category ? `Categoría: ${product.category}` : null,
      product.description ? `Descripción: ${product.description}` : null,
      `Precio ${retailLabel}: $${retailNum.toLocaleString('es-MX')} MXN`,
      wholesaleNum > 0
        ? `Precio ${wholesaleLabel}: $${wholesaleNum.toLocaleString('es-MX')} MXN`
        : null,
      `Opciones disponibles (${opt1} / ${opt2}): ${availableSummary || 'Consultar disponibilidad'}`,
    ]
      .filter(Boolean)
      .join('\n')

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          systemInstruction: `Eres un experto en ventas por WhatsApp e Instagram para negocios de "${preset.label}" en México. Redacta textos persuasivos, naturales y listos para copiar y pegar sin corchetes ni espacios por rellenar. Usa el vocabulario natural de este giro (no hables de tallas ni envíos textiles si es cafetería/alimentos o belleza) y utiliza únicamente los precios y opciones proporcionados.`,
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              whatsappStatus: { type: Type.STRING },
              whatsappBroadcast: { type: Type.STRING },
              instagramCaption: { type: Type.STRING },
            },
            required: ['whatsappStatus', 'whatsappBroadcast', 'instagramCaption'],
          },
        },
      })
    )

    const rawText = response.text?.trim()
    if (!rawText) {
      return NextResponse.json(
        { error: 'No se pudo generar el texto promocional.' },
        { status: 500 }
      )
    }

    const copy = GeneratedCopySchema.parse(JSON.parse(rawText))

    return NextResponse.json({ copy, catalogUrl })
  } catch (err) {
    return NextResponse.json(
      { error: formatAiErrorMessage(err) },
      { status: 500 }
    )
  }
}