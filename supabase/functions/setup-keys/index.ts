// Creates the notification key pair (VAPID), once, inside the project.
//
// The private half has to live where the Edge Functions can read it, and
// nowhere else: not in the repo, not in a dashboard field someone types into,
// not in anyone's clipboard. So it is born here, written straight to
// app_config, and only the public half - which the app bundle needs - is
// returned. Called by hand once after setup, with the cron secret that the
// database generated:
//
//   select net.http_post(
//     url := replace((select functions_url from public.app_config), '/send-reminders', '/setup-keys'),
//     headers := jsonb_build_object('x-cron-secret', (select cron_secret from public.app_config)),
//     body := '{}'::jsonb);
//
// It never replaces an existing pair: a new pair would silently break every
// device already subscribed.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { generateVapidKeys } from '../_shared/vapidKeys.ts'

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false } },
)

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

Deno.serve(async (request) => {
  const { data, error } = await admin
    .from('app_config')
    .select('vapid_public_key, vapid_private_key, cron_secret')
    .single()
  if (error || !data) return json({ error: 'not_configured' }, 500)
  if (request.headers.get('x-cron-secret') !== data.cron_secret) return json({ error: 'forbidden' }, 403)

  if (data.vapid_public_key && data.vapid_private_key) {
    return json({ ok: true, created: false, publicKey: data.vapid_public_key })
  }

  const keys = await generateVapidKeys()
  // Only fill an empty row: a concurrent call that got there first wins.
  const { data: updated, error: updateError } = await admin
    .from('app_config')
    .update({ vapid_public_key: keys.publicKey, vapid_private_key: keys.privateKey })
    .eq('id', true)
    .is('vapid_private_key', null)
    .select('vapid_public_key')
  if (updateError) return json({ error: updateError.message }, 500)
  if (!updated?.length) return json({ error: 'raced' }, 409)
  return json({ ok: true, created: true, publicKey: keys.publicKey })
})
