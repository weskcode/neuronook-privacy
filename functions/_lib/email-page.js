import { SECURITY_HEADERS } from './request.js';

export const escapeHtml = text =>
  String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

const PAGE_STYLE = `
:root{color-scheme:light dark;--page:#edf2e2;--card:#fff9ed;--ink:#203e32;--soft:#435c50;--accent:#284b38;--warm:#b54724;--line:#c4ceb9;--btn-ink:#fff9ed}
@media (prefers-color-scheme:dark){:root{--page:#12211b;--card:#1a2e26;--ink:#f3efe3;--soft:#b4c4ba;--accent:#63b98b;--warm:#e68a63;--line:#30483d;--btn-ink:#12211b}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:var(--page);color:var(--ink);font:500 16px/1.55 ui-rounded,'SF Pro Rounded',system-ui,-apple-system,sans-serif}
main{width:min(100%,520px);background:var(--card);border:1px solid var(--line);border-radius:24px;padding:32px 28px;box-shadow:0 24px 48px -28px rgba(20,42,33,.28)}
.eyebrow{margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--warm)}
h1{margin:0 0 12px;font-size:26px;line-height:1.2}
p{margin:0 0 16px;color:var(--soft)}
.actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:20px}
button,.btn{display:inline-block;padding:12px 20px;border:0;border-radius:999px;background:var(--accent);color:var(--btn-ink);font-family:inherit;font-size:15px;font-weight:700;line-height:1.2;text-decoration:none;cursor:pointer}
.link{color:var(--ink);font-weight:600;text-underline-offset:3px}
button:focus-visible,a:focus-visible{outline:3px solid var(--warm);outline-offset:2px}
.note{margin-top:20px;font-size:13.5px}
`;

export function renderEmailPage({ title, heading, bodyHtml, status = 200 }) {
  const nonce = crypto.randomUUID();
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`,
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  };
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)} · NeuroNook</title>
<style nonce="${nonce}">${PAGE_STYLE}</style>
</head>
<body>
<main>
  <p class="eyebrow">NeuroNook</p>
  <h1>${escapeHtml(heading)}</h1>
  ${bodyHtml}
</main>
</body>
</html>`;
  return new Response(html, { status, headers });
}
