// Edge Function: notify-registration
// Tells the platform owner that a company has signed up.
//
// Nothing in the app calls this any more (handle_onboarding stopped using the webhook), and the
// function is reachable by anyone holding the public anon key, so it now refuses a request that
// does not carry the shared secret, and it escapes every value it is given: what arrives here is
// a stranger's form input, not markup.
const ADMIN_EMAIL = 'lukajaklic1@gmail.com'

const esc = (v: unknown) =>
  String(v ?? '').slice(0, 200).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

Deno.serve(async (req) => {
  try {
    const secret = Deno.env.get('NOTIFY_SECRET')
    if (!secret || req.headers.get('x-notify-secret') !== secret) {
      return new Response('forbidden', { status: 403 })
    }

    const { company_name, first_name, last_name, email } = await req.json()

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) {
      console.error('RESEND_API_KEY not set')
      return new Response('missing api key', { status: 500 })
    }

    const from = Deno.env.get('NOTIFY_FROM') ?? 'Fenestio <noreply@fenestio.com>'
    const panel = Deno.env.get('ALLOWED_ORIGIN') ?? 'https://ponudbe-za-obrtnike.vercel.app'

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: ADMIN_EMAIL,
        subject: `Nova registracija: ${esc(company_name)}`,
        html: `
          <h2>Nova registracija na Fenestio</h2>
          <p><strong>Podjetje:</strong> ${esc(company_name)}</p>
          <p><strong>Kontakt:</strong> ${esc(first_name)} ${esc(last_name)} (${esc(email)})</p>
          <p><a href="${panel}/super-admin/companies">Odpri admin panel →</a></p>
        `,
      }),
    })

    if (!res.ok) {
      console.error('Resend error:', await res.text())
      return new Response('email failed', { status: 500 })
    }
    return new Response('ok', { status: 200 })
  } catch (e) {
    console.error(e)
    return new Response('error', { status: 500 })
  }
})
