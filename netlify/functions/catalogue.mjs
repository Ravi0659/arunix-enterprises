import { getStore } from '@netlify/blobs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import seed from './seed.json' with { type: 'json' };

const cookie = 'arunix_admin';
const sessionSeconds = 4 * 60 * 60;
const reply = (data, status = 200, extra = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', ...extra }
});
const hash = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
function equals(a, b) {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}
function authorized(request, secret) {
  const token = request.headers.get('cookie')?.split('; ').find(value => value.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (!token || !/^\d+\.[a-f0-9]{64}$/.test(token)) return false;
  const [expiry, signature] = token.split('.');
  return Number(expiry) > Date.now() && equals(signature, hash(secret, expiry));
}
function validProduct(product) {
  return product && typeof product.name === 'string' && product.name.trim().length > 0 && product.name.length <= 100
    && typeof product.category === 'string' && product.category.trim().length > 0 && product.category.length <= 60
    && Number.isSafeInteger(product.price) && product.price >= 1 && product.price <= 10000000
    && typeof product.description === 'string' && product.description.length <= 350
    && typeof product.image === 'string' && product.image.length <= 150000
    && /^(?:products\/[a-zA-Z0-9_-]+\.webp|data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/=]+)?$/.test(product.image);
}
export default async function handler(request) {
  const url = new URL(request.url);
  const action = url.searchParams.get('action');
  const password = process.env.ARUNIX_ADMIN_PASSWORD;
  const secret = process.env.ARUNIX_SESSION_SECRET;
  const configured = password?.length >= 16 && secret?.length >= 32;
  const cookieOptions = 'Path=/; HttpOnly; SameSite=Strict; Secure';
  try {
    if (request.method === 'GET' && action === 'session') {
      return reply({ authenticated: Boolean(configured && authorized(request, secret)), configured: Boolean(configured) });
    }
    if (request.method === 'GET') {
      const store = getStore({ name: 'arunix-catalogue', consistency: 'strong' });
      return reply(await store.get('products', { type: 'json' }) ?? seed);
    }
    if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) return reply({ error: 'Request not allowed.' }, 403);
    if (!configured) return reply({ error: 'Admin access has not been configured.' }, 503);
    if (action === 'logout') return reply({ ok: true }, 200, { 'Set-Cookie': cookie + '=; Max-Age=0; ' + cookieOptions });
    if (action === 'login') {
      const { password: input } = await request.json();
      if (typeof input !== 'string' || input.length > 512 || !equals(hash(secret, input), hash(secret, password))) {
        return reply({ error: 'Incorrect password.' }, 401);
      }
      const expiry = String(Date.now() + sessionSeconds * 1000);
      return reply({ ok: true }, 200, { 'Set-Cookie': cookie + '=' + expiry + '.' + hash(secret, expiry) + '; Max-Age=' + sessionSeconds + '; ' + cookieOptions });
    }
    if (!authorized(request, secret)) return reply({ error: 'Sign in again to save changes.' }, 401);
    const raw = await request.text();
    if (raw.length > 3200000) return reply({ error: 'Catalogue is too large. Use smaller images.' }, 413);
    const { index, previous, product } = JSON.parse(raw);
    if (!Number.isSafeInteger(index) || index < 0 || !validProduct(product)) return reply({ error: 'Check the product name, category, price and image.' }, 400);
    const store = getStore({ name: 'arunix-catalogue', consistency: 'strong' });
    const current = await store.getWithMetadata('products', { type: 'json' });
    const items = current?.data ?? seed;
    if (index > items.length || items.length >= 100 && index === items.length
        || JSON.stringify(items[index] ?? null) !== JSON.stringify(previous)) {
      return reply({ error: 'Catalogue changed. Reload before saving.' }, 409);
    }
    const next = [...items];
    const { name, category, price, description, image } = product;
    next[index] = { name: name.trim(), category: category.trim(), price, description: description.trim(), image };
    const write = await store.setJSON('products', next, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
    if (!write.modified) return reply({ error: 'Catalogue changed. Reload before saving.' }, 409);
    return reply(next);
  } catch (error) {
    if (error instanceof SyntaxError) return reply({ error: 'Invalid request.' }, 400);
    console.error('Catalogue request failed', error?.name);
    return reply({ error: 'Catalogue service is temporarily unavailable.' }, 503);
  }
}
