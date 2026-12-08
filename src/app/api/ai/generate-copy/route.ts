import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI, Type } from '@google/genai'
import { z } from 'zod'
import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'

import { ColorVariant } from '@/src/types/catalog'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'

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

    const availableSummary = variants
      .map((v) => {
        const activeSizes = v.sizes
          .filter((s) => s.available)
          .map((s) => s.size)
        return activeSizes.length > 0
          ? `${v.color} (tallas: ${activeSizes.join(', ')})`
          : null
      })
      .filter(Boolean)
      .join(' | ')

    const origin = req.nextUrl.origin
    const catalogUrl = `${origin}/${store.slug}`

    const prompt = [
      `Tienda: ${store.name}`,
      `Link del catálogo: ${catalogUrl}`,
      `Producto: ${product.name}`,
      product.category ? `Categoría: ${product.category}` : null,
      product.description ? `Descripción: ${product.description}` : null,
      `Precio Menudeo: $${Number(product.retailPrice).toLocaleString('es-MX')} MXN`,
      `Precio Mayoreo: $${Number(product.wholesalePrice).toLocaleString('es-MX')} MXN`,
      `Variantes disponibles: ${availableSummary || 'Consultar disponibilidad'}`,
    ]
      .filter(Boolean)
      .join('\n')

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        systemInstruction:
          'Eres un experto en ventas por WhatsApp e Instagram para comerciantes en México. Redacta textos persuasivos, naturales y listos para copiar y pegar sin corchetes ni espacios por rellenar. Usa únicamente los precios, colores y tallas proporcionados.',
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
    const message =
      err instanceof Error
        ? err.message
        : 'Error al generar textos promocionales.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}