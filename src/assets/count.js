// The only script on neuronook.app. /website-privacy/ says what it counts.
// It saves nothing in the browser and sends no address, ID or query string.
const canonical = document.querySelector('link[rel="canonical"]');
const optedOut = navigator.globalPrivacyControl || navigator.doNotTrack === '1' || navigator.webdriver;

function device() {
  const agent = navigator.userAgent;
  if (/iPad|Tablet|Android(?!.*Mobile)/.test(agent)) return 'tablet';
  // iPadOS Safari calls itself a Mac, and no Mac has a touch screen.
  if (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) return 'tablet';
  return /Mobi|iPhone/.test(agent) ? 'phone' : 'computer';
}

function referrer() {
  try {
    const { hostname } = new URL(document.referrer);
    return hostname === location.hostname ? undefined : hostname;
  } catch {
    return undefined;
  }
}

if (canonical && !optedOut) {
  const page = new URL(canonical.href).pathname;
  const option = location.pathname === '/' ? document.querySelector('.show')?.className.match(/show-([a-z])\b/)?.[1] : undefined;
  const send = facts => fetch('/count', {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    body: JSON.stringify({ page, option, ...facts }),
  }).catch(() => {});

  const view = () => send({ kind: 'view', referrer: referrer(), device: device() });
  if (document.prerendering) document.addEventListener('prerenderingchange', view, { once: true });
  else view();

  let tapped = false;
  document.addEventListener('click', event => {
    if (tapped || !event.target.closest?.('a[href*="/id6745560129"]')) return;
    tapped = true;
    send({ kind: 'tap' });
  });
}
