import { NextRequest, NextResponse } from 'next/server'

import { vitriniaWhatsAppAdapter } from '@/src/modules/catalog-ai/whatsapp.adapter'
import {
  handleIncomingWhatsAppMessage,
  verifyWebhookHandshake,
  verifyWhatsappWebhookSignature,
} from '@/src/modules/whatsapp-ai'

export async function GET(req: NextRequest) {
  const result = verifyWebhookHandshake(
    req.nextUrl.searchParams,
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
  )

  if (!result.valid) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return new NextResponse(result.challenge, {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  })
}

export async function POST(req: NextRequest) {
  let rawBody: string
  try {
    rawBody = await req.text()
  } catch {
    return NextResponse.json(
      { error: 'Unable to read request body.' },
      { status: 400 }
    )
  }

  const signature = verifyWhatsappWebhookSignature({
    rawBody,
    signatureHeader: req.headers.get('x-hub-signature-256'),
    appSecret: process.env.WHATSAPP_APP_SECRET,
  })

  if (!signature.valid) {
    return NextResponse.json(
      { error: signature.error },
      { status: signature.status }
    )
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload.' },
      { status: 400 }
    )
  }

  try {
    const result = await handleIncomingWhatsAppMessage(
      payload,
      vitriniaWhatsAppAdapter
    )

    if (!result.handled && result.reason === 'error') {
      console.error('[WHATSAPP_WEBHOOK_ERROR]', {
        tenantId: result.tenantId,
        error: result.error,
      })
    }

    return NextResponse.json({
      received: true,
      handled: result.handled,
      reason: result.reason,
    })
  } catch (error) {
    console.error('[WHATSAPP_WEBHOOK_UNEXPECTED_ERROR]', error)
    return NextResponse.json({
      received: true,
      handled: false,
      reason: 'error',
    })
  }
}
