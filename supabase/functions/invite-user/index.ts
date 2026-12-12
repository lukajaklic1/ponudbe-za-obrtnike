// Edge Function: invite-user
// Admin-only. Creates a user_invitations row and sends a Supabase invite email.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? 'https://www.fenestio.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const { email, is_admin, first_name, last_name, department_id, job_title, permissions } = await req.json()
    // Where the invitation leads is ours to decide: a redirect taken from the request would carry
    // the invitation's token to whatever address the caller named.
    const origin = Deno.env.get('ALLOWED_ORIGIN') ?? 'https://www.fenestio.com'
    if (typeof email !== 'string' || email.length > 160 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return json({ error: 'email required' }, 400)
    }
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null)

    const url = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

    // Identify the caller from their JWT
    const authHeader = req.headers.get('Authorization') ?? ''
    const callerClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } })
    const { data: { user: caller } } = await callerClient.auth.getUser()
    if (!caller) return json({ error: 'unauthorized' }, 401)

    const admin = createClient(url, serviceKey)

    // Verify the caller is an admin and get their company
    const { data: callerProfile } = await admin
      .from('users')
      .select('company_id, is_admin, is_active')
      .eq('id', caller.id)
      .single()
    if (!callerProfile?.is_admin || callerProfile?.is_active === false) return json({ error: 'forbidden' }, 403)

    // Record the invitation
    const token = crypto.randomUUID()
    const { error: invErr } = await admin.from('user_invitations').insert({
      company_id: callerProfile.company_id,
      email,
      token,
      invited_by: caller.id,
      is_admin: !!is_admin,
      first_name: text(first_name, 100),
      last_name: text(last_name, 100),
      department_id: department_id || null,
      job_title: text(job_title, 120),
      permissions: is_admin ? null : (permissions ?? null),
      status: 'pending',
    })
    if (invErr) return json({ error: invErr.message }, 400)

    // Send the Supabase invite email — append token to redirect URL so
    // AcceptInvitePage can pass it to accept_invitation(p_token)
    const redirectWithToken = `${origin}/accept-invite?token=${token}`
    // the e-mail template greets them by name and says who asked them in, and to which company
    const [{ data: comp }, { data: inviter }] = await Promise.all([
      admin.from('companies').select('name').eq('id', callerProfile.company_id).single(),
      admin.from('users').select('first_name, last_name').eq('id', caller.id).single(),
    ])
    const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: redirectWithToken,
      data: {
        first_name: text(first_name, 100) ?? '',
        company_name: comp?.name ?? '',
        inviter_name: [inviter?.first_name, inviter?.last_name].filter(Boolean).join(' '),
      },
    })
    if (inviteErr) return json({ error: inviteErr.message }, 400)

    return json({ ok: true }, 200)
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
