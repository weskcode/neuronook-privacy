// Cloudflare does not promise `_headers` on Function responses. check-site keeps this copy equal to it.
export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; connect-src 'self'; frame-src 'none'; media-src 'none'; worker-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), attribution-reporting=(), join-ad-interest-group=(), run-ad-auction=()',
};

const BOTS = /bot\b|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp\/|curl|wget|python|node-fetch|uptime|monitor/i;

export function mayCount({ headers }) {
  if (headers.get('Sec-GPC') === '1' || headers.get('DNT') === '1') return false;
  const site = headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin') return false;
  const agent = headers.get('User-Agent');
  return Boolean(agent) && !BOTS.test(agent);
}

// Everyone, search engines included, gets the same option during one UTC hour.
// Adding the day moves each option to a different hour the next day.
export function optionAt(time, arms) {
  return arms[(Math.floor(time / 3600000) + Math.floor(time / 86400000)) % arms.length];
}
