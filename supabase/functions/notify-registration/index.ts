// Edge Function: notify-registration
// Tells the platform owner, by e-mail, that a company has signed up.
//
// The app calls it right after the company is made. It trusts nothing it is sent: it reads the
// caller's own company with the service key, sends only for a company made in the last hour, and only
// once (companies.registration_notified_at). So the public key cannot be used to send mail at will.
// Needs RESEND_API_KEY (and a verified sender domain at Resend); optional NOTIFY_TO, NOTIFY_FROM.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const origin = Deno.env.get('ALLOWED_ORIGIN') ?? 'https://www.fenestio.com'
const cors = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const esc = (v: unknown) =>
  String(v ?? '').slice(0, 200).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await caller.auth.getUser()
    if (!user) return json({ error: 'unauthorized' }, 401)

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: me } = await admin.from('users').select('company_id, first_name, last_name, email').eq('id', user.id).single()
    if (!me?.company_id) return json({ ok: false }, 200)
    const { data: c } = await admin.from('companies')
      .select('id, name, created_at, registration_notified_at').eq('id', me.company_id).single()
    if (!c || c.registration_notified_at || Date.parse(c.created_at) < Date.now() - 3600_000) return json({ ok: false }, 200)

    // claim it first, so two calls at once cannot send two mails
    const { data: claimed } = await admin.from('companies')
      .update({ registration_notified_at: new Date().toISOString() })
      .eq('id', c.id).is('registration_notified_at', null).select('id')
    if (!claimed?.length) return json({ ok: false }, 200)

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) { console.error('RESEND_API_KEY not set'); return json({ error: 'missing api key' }, 500) }
    const to = Deno.env.get('NOTIFY_TO') ?? 'lukajaklic1@gmail.com'
    const from = Deno.env.get('NOTIFY_FROM') ?? 'Fenestio <obvestila@fenestio.com>'

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to,
        subject: `Nova registracija: ${esc(c.name)}`,
        html: `
          <div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 24px; color: #101112;">
            <h2 style="margin: 0 0 16px;">Nova registracija na Fenestio</h2>
            <p style="margin: 0;"><strong>Podjetje:</strong> ${esc(c.name)}</p>
            <p style="margin: 0;"><strong>Kontakt:</strong> ${esc(me.first_name)} ${esc(me.last_name)}</p>
            <p style="margin: 0 0 16px;"><strong>E-pošta:</strong> ${esc(me.email ?? user.email)}</p>
            <p style="margin: 0;"><a href="${origin}/super-admin/companies/${c.id}">Odprite podjetje v nadzorni plošči</a></p>
          </div>`,
      }),
    })
    if (!res.ok) {
      console.error('Resend error:', await res.text())
      // let a later call try again
      await admin.from('companies').update({ registration_notified_at: null }).eq('id', c.id)
      return json({ error: 'email failed' }, 500)
    }
    return json({ ok: true }, 200)
  } catch (e) {
    console.error(e)
    return json({ error: 'error' }, 500)
  }
})
