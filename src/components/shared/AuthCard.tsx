import Link from 'next/link'
import { ReactNode } from 'react'

interface AuthCardProps {
  title: string
  subtitle: string
  error?: string | null
  footerText: string
  footerLinkText: string
  footerHref: string
  children: ReactNode
}

export function AuthCard({
  title,
  subtitle,
  error,
  footerText,
  footerLinkText,
  footerHref,
  children,
}: AuthCardProps) {
  return (
    <div className="min-h-dvh flex flex-col justify-center bg-gray-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="inline-flex items-center rounded-full bg-gray-900 px-3 py-1 text-xs font-semibold tracking-wide text-white">
            CATÁLOGO EXPRÉS IA
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-gray-900">
            {title}
          </h1>
          <p className="mt-1 text-sm text-gray-600">{subtitle}</p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {children}
        </div>

        <p className="mt-6 text-center text-sm text-gray-600">
          {footerText}{' '}
          <Link
            href={footerHref}
            className="font-semibold text-gray-900 underline-offset-4 hover:underline"
          >
            {footerLinkText}
          </Link>
        </p>
      </div>
    </div>
  )
}