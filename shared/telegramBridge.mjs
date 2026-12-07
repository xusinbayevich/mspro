import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// XMLoginBot / platforma protokoli v1. HTTP usuli va yo'li ham imzolanadi.
export function bridgeHeaders(secret, path, body, now = Date.now(), nonce = randomBytes(16).toString('hex')) {
  if (typeof secret !== 'string' || secret.length < 32) throw Error('Bot ko‘prigi siri kamida 32 belgi bo‘lsin.');
  const time = String(Math.floor(now / 1000));
  const signature = createHmac('sha256', secret).update(`POST\n${path}\n${time}\n${nonce}\n${body}`).digest('hex');
  return { 'content-type': 'application/json', 'x-xm-time': time, 'x-xm-nonce': nonce, 'x-xm-signature': signature };
}

export function bridgeVerified(secret, path, body, headers, now = Date.now()) {
  const time = headers['x-xm-time'], nonce = headers['x-xm-nonce'], signature = headers['x-xm-signature'];
  if (!secret || secret.length < 32 || typeof time !== 'string' || !/^\d{10,12}$/.test(time) ||
    typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce) || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
    Math.abs(Math.floor(now / 1000) - Number(time)) > 60) return false;
  const expected = bridgeHeaders(secret, path, body, Number(time) * 1000, nonce)['x-xm-signature'];
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

export function bridgeOrigin(value) {
  const u = new URL(value);
  if (u.username || u.password || u.pathname !== '/' || u.search || u.hash ||
    u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) throw Error('Bot ko‘prigi faqat lokal HTTP manzilida ishlaydi.');
  return u.origin;
}
