// Sends phone notifications through Firebase Cloud Messaging (HTTP v1).
interface Account { project_id: string; client_email: string; private_key: string }
export interface Push { title: string; body: string; channel: 'messages' | 'calls' | 'games'; tag: string; open: string }

const b64 = (d: ArrayBuffer | string) =>
  btoa(typeof d === 'string' ? d : String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let cached = { token: '', until: 0 };

async function accessToken(a: Account): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached.until > now + 60) return cached.token;
  const der = Uint8Array.from(atob(a.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({
    iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }))}`;
  const sig = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body)));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${body}.${sig}` }),
  });
  if (!r.ok) throw new Error(`Firebase sign-in failed: ${r.status}`);
  const j = await r.json<{ access_token: string; expires_in: number }>();
  cached = { token: j.access_token, until: now + j.expires_in };
  return cached.token;
}

export const fcmMessage = (token: string, p: Push) => ({
  message: {
    token,
    notification: { title: p.title, body: p.body },
    data: { open: p.open },
    android: {
      priority: 'HIGH', ttl: p.channel === 'calls' ? '45s' : '86400s',
      notification: { channel_id: p.channel, tag: p.tag, default_sound: true, default_vibrate_timings: true, notification_priority: p.channel === 'calls' ? 'PRIORITY_MAX' : 'PRIORITY_HIGH' },
    },
  },
});
/** Returns the device tokens that no longer exist, so they can be forgotten. */
export async function sendPush(accountJson: string, tokens: string[], p: Push): Promise<string[]> {
  const a: Account = JSON.parse(accountJson), auth = await accessToken(a), dead: string[] = [];
  await Promise.all(tokens.map(async tk => {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: 'POST', headers: { authorization: `Bearer ${auth}`, 'content-type': 'application/json' }, body: JSON.stringify(fcmMessage(tk, p)),
    });
    if (r.status === 404) dead.push(tk);
    else if (!r.ok) console.error('push failed', r.status, (await r.text()).slice(0, 300));
  }));
  return dead;
}
