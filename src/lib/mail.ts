import { Resend } from 'resend'

const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL ||
  'Catálogo Exprés IA <onboarding@resend.dev>'

function buildOtpHtml(code: string): string {
  return `
    <div style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
      <div style="max-width:480px;margin:0 auto;padding:32px 16px;">
        <div style="background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:32px;">
          <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6b7280;">
            Catálogo Exprés IA
          </p>
          <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#111827;">
            Recupera tu contraseña
          </h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#374151;">
            Usa este código de 6 dígitos para crear una nueva contraseña:
          </p>
          <div style="margin:0 0 24px;padding:18px 12px;background-color:#f9fafb;border:1px dashed #d1d5db;border-radius:12px;text-align:center;">
            <span style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:0.35em;color:#111827;">
              ${code}
            </span>
          </div>
          <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#374151;">
            El código vence en <strong>10 minutos</strong> y solo puede usarse una vez.
          </p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
            Si no solicitaste este cambio, ignora este correo: tu contraseña actual seguirá funcionando.
          </p>
        </div>
        <p style="margin:16px 0 0;text-align:center;font-size:12px;color:#9ca3af;">
          Este es un mensaje automático, no respondas a este correo.
        </p>
      </div>
    </div>
  `
}

export async function sendPasswordResetOtpEmail(
  to: string,
  code: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY

  // Fallback local: permite probar el flujo sin credenciales de Resend.
  if (!apiKey) {
    console.log(`[DEV OTP] Código para ${to}: ${code}`)
    return
  }

  const resend = new Resend(apiKey)

  const { error } = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    subject: 'Tu código para restablecer la contraseña',
    html: buildOtpHtml(code),
    text: `Tu código para restablecer la contraseña es ${code}. Vence en 10 minutos y solo puede usarse una vez.`,
  })

  if (error) {
    throw new Error(error.message || 'No se pudo enviar el correo de recuperación.')
  }
}
