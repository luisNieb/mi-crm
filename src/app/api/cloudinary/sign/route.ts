import { NextRequest, NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import { getCurrentUser } from '@/src/lib/auth'
import { request } from 'https';


cloudinary.config({
  cloud_name: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
})

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user || (!user.store && user.role !== 'SUPERADMIN')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const timestamp = Math.round(Date.now() / 1000)
    const folder =
      body.scope === 'admin-banner' && user.role === 'SUPERADMIN'
        ? 'catalogo-expres/admin-banners'
        : `catalogo-expres/${user.store?.slug || 'general'}`

    // Parámetros que deben coincidir exactamente entre la firma y el FormData del cliente
    const paramsToSign = {
      timestamp,
      folder,
    }

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET!
    )

    return NextResponse.json({
      signature,
      timestamp,
      folder,
      cloudName: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
    })
  } catch (error) {
    console.error('Error firmando petición Cloudinary:', error)
    return NextResponse.json(
      { error: 'No se pudo generar la firma de subida' },
      { status: 500 }
    )
  }
}