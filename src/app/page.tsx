import { LoginClient } from './(auth)/login/LoginClient'

export default function Home() {
  return <LoginClient initialMode="owner" />
}
