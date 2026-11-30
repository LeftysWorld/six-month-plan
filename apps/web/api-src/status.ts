// What's actually running behind the app, for Settings: the Supabase functions that send reminders,
// serve the calendar feed and email your partner, and the push key. Served by the app on Vercel at
// /api/status/services, for your sign-in only. Bundled into apps/web/api/status/[route].js by
// apps/web/scripts/build-agent-api.mjs.
//
// Settings in Vercel: SUPABASE_SERVICE_ROLE_KEY (to check your sign-in) and VITE_SUPABASE_URL.

import { createClient } from '@supabase/supabase-js';

declare const process: { env: Record<string, string | undefined> };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Is a Supabase Edge Function deployed? An undeployed one answers 404 "Requested function was not found". */
async function functionLive(base: string, name: string): Promise<boolean | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${base}/functions/v1/${name}`, { method: 'GET', signal: ctrl.signal });
    clearTimeout(t);
    const text = await res.text().catch(() => '');
    if (res.status === 404 && /requested function was not found|NOT_FOUND/i.test(text)) return false;
    return true;
  } catch {
    return null;
  }
}

/** The pieces behind reminders, the calendar feed and partner emails: true live, false missing, null couldn't tell. */
export async function systemStatus(env: (name: string) => string | undefined): Promise<{ push_key: boolean; reminders: boolean | null; calendar: boolean | null; digests: boolean | null }> {
  const base = (env('SUPABASE_URL') ?? env('VITE_SUPABASE_URL') ?? '').replace(/\/+$/, '');
  const names = ['send-reminders', 'calendar', 'send-digests'];
  const [reminders, calendar, digests] = base ? await Promise.all(names.map((n) => functionLive(base, n))) : [null, null, null];
  return { push_key: !!(env('VITE_VAPID_PUBLIC_KEY') ?? '').trim(), reminders: reminders ?? null, calendar: calendar ?? null, digests: digests ?? null };
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: 'setup', message: 'Add SUPABASE_SERVICE_ROLE_KEY in Vercel → Settings → Environment Variables, then redeploy.' }, 503);
  const route = new URL(req.url).pathname.split('/').filter(Boolean).at(-1);
  if (req.method !== 'GET' || route !== 'services') return json({ error: 'not_found' }, 404);

  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!bearer) return json({ error: 'unauthorized' }, 401);
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.auth.getUser(bearer);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  return json(await systemStatus((name) => process.env[name]));
}

export const GET = handle;
export const OPTIONS = handle;
