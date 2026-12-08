import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'

const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET || 'fallback_dev_secret_key_change_in_prod'
)

const PROTECTED_PREFIXES = ['/inventario', '/nuevo', '/configuracion']

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  if (!isProtected) {
    return NextResponse.next()
  }

  const token = req.cookies.get('catalogo_session')?.value
  if (!token) {
    return NextResponse.redirect(new URL('/login', req.url))
  }

  try {
    await jwtVerify(token, secretKey)
    return NextResponse.next()
  } catch {
    const response = NextResponse.redirect(new URL('/login', req.url))
    response.cookies.delete('catalogo_session')
    return response
  }
}

export const config = {
  matcher: ['/inventario/:path*', '/nuevo/:path*', '/configuracion/:path*'],
}