import { LoginClient } from './LoginClient'

// El modo inicial depende de ?modo=colaborador (searchParams por request).
export const instant = false

interface LoginPageProps {
  searchParams: Promise<{ modo?: string | string[] }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  const modo = Array.isArray(params.modo) ? params.modo[0] : params.modo

  return (
    <LoginClient
      initialMode={modo === 'colaborador' ? 'staff' : 'owner'}
    />
  )
}
