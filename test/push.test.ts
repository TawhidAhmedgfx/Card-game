import { afterEach, expect, test, vi } from 'vitest';
import { sendPush } from '../server/src/push';

afterEach(() => vi.unstubAllGlobals());
test('push signs in with a valid signature and reports dead devices', async () => {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', k.privateKey)).toString('base64')}\n-----END PRIVATE KEY-----\n`;
  const sent: any[] = [];
  vi.stubGlobal('fetch', async (u: string, o: any) => {
    if (u.includes('oauth2')) {
      const [h, b, s] = o.body.get('assertion').split('.');
      expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k.publicKey, Buffer.from(s, 'base64url'), new TextEncoder().encode(`${h}.${b}`))).toBe(true);
      return Response.json({ access_token: 'T', expires_in: 3600 });
    }
    expect(u).toBe('https://fcm.googleapis.com/v1/projects/demo/messages:send'); expect(o.headers.authorization).toBe('Bearer T');
    const m = JSON.parse(o.body).message; sent.push(m);
    return m.token === 'gone' ? Response.json({}, { status: 404 }) : Response.json({ name: 'x' });
  });
  const dead = await sendPush(JSON.stringify({ project_id: 'demo', client_email: 'a@b', private_key: pem }), ['ok', 'gone'], { title: 'রাকিব', body: 'কিরে', channel: 'messages', tag: 't', open: 'chat:x' });
  expect(dead).toEqual(['gone']); expect(sent[0].data.open).toBe('chat:x'); expect(sent[0].android.priority).toBe('HIGH');
});
