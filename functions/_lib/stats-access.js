const SITE = 'https://neuronook.app';
const TEAM_DOMAIN = /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/;
const SIGNATURE = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

function decode(part) {
  return Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

function parse(part) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(part)));
}

export async function isStatsOwner(request, { STATS_ACCESS_TEAM, STATS_ACCESS_AUD, STATS_OWNER_EMAIL }) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (new URL(request.url).origin !== SITE || !TEAM_DOMAIN.test(STATS_ACCESS_TEAM) ||
    !STATS_ACCESS_AUD || !STATS_OWNER_EMAIL || !token || token.length > 8192) return false;

  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return false;

  try {
    const [header, payload, signature] = parts;
    const { alg, kid } = parse(header);
    const { aud, email, exp, iss, nbf, type } = parse(payload);
    const now = Date.now() / 1000;
    if (alg !== 'RS256' || typeof kid !== 'string' || !kid || type !== 'app' || iss !== STATS_ACCESS_TEAM ||
      !Array.isArray(aud) || !aud.includes(STATS_ACCESS_AUD) || email !== STATS_OWNER_EMAIL ||
      !Number.isFinite(exp) || exp <= now || !Number.isFinite(nbf) || nbf > now) return false;

    const response = await fetch(`${STATS_ACCESS_TEAM}/cdn-cgi/access/certs`, { redirect: 'manual' });
    if (response.status !== 200) return false;
    const { keys } = await response.json();
    const jwk = keys.find(key => key.kid === kid && key.kty === 'RSA');
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, SIGNATURE, false, ['verify']);
    return await crypto.subtle.verify(SIGNATURE, key, decode(signature), new TextEncoder().encode(`${header}.${payload}`));
  } catch {
    return false;
  }
}
