'use client'

import { Input } from '@/src/components/ui/Input'

interface SocialLinksCardProps {
  instagramUrl: string
  facebookUrl: string
  tiktokUrl: string
  onChangeInstagram: (val: string) => void
  onChangeFacebook: (val: string) => void
  onChangeTiktok: (val: string) => void
}

export function SocialLinksCard({
  instagramUrl,
  facebookUrl,
  tiktokUrl,
  onChangeInstagram,
  onChangeFacebook,
  onChangeTiktok,
}: SocialLinksCardProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-3.5">
      <div>
        <h2 className="text-sm font-bold text-gray-900">Redes Sociales (Opcional)</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Puedes escribir solo tu @usuario o pegar el enlace completo de tu perfil.
        </p>
      </div>

      <Input
        label="Instagram"
        placeholder="@modaslupita o https://instagram.com/..."
        value={instagramUrl}
        onChange={(e) => onChangeInstagram(e.target.value)}
      />

      <Input
        label="Facebook"
        placeholder="ModasLupitaOficial o https://facebook.com/..."
        value={facebookUrl}
        onChange={(e) => onChangeFacebook(e.target.value)}
      />

      <Input
        label="TikTok"
        placeholder="@modaslupita o https://tiktok.com/@..."
        value={tiktokUrl}
        onChange={(e) => onChangeTiktok(e.target.value)}
      />
    </section>
  )
}