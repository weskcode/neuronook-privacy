import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { SECURITY_HEADERS } from '../functions/_lib/request.js';
import app from '../src/_data/app.json' with { type: 'json' };
import counter from '../src/_data/counter.js';
import homeTest from '../src/_data/homeTest.js';

const read = file => readFile(file, 'utf8');
const COUNTER = /<script type="module" src="\/assets\/v\/count\.[0-9a-f]{8}\.js"><\/script>/g;
const isLocalPath = target => /^\/(?![/\\])/.test(target);
const postPages = [
  'blog/welcome/index.html',
  'blog/apps-for-adhd-mood-check-ins/index.html',
  'blog/why-blank-page-journals-fail-adhd/index.html',
  'blog/top-youtube-channels-and-podcasts-for-adhd-and-autism/index.html',
  'blog/what-is-neuronook-mood-journal-you-play/index.html',
  'blog/daily-check-in-questions-to-ask-yourself/index.html',
  'blog/start-a-mood-journal-when-you-hate-writing/index.html',
  'blog/private-mood-tracker-no-account/index.html',
  'blog/mood-tracking-when-you-cannot-name-the-feeling/index.html',
  'blog/gamified-mood-journal-what-helps/index.html',
  'blog/self-care-apps-without-streaks/index.html',
  'blog/log-state-of-mind-iphone/index.html',
  'blog/mood-tracker-widget-iphone/index.html',
  'blog/google-sheets-mood-tracker/index.html',
  'blog/get-back-into-journaling/index.html',
];
const pages = [
  'index.html',
  'adhd/index.html',
  'about/index.html',
  'faq/index.html',
  'updates/index.html',
  'privacy/index.html',
  'support/index.html',
  'website-privacy/index.html',
  'terms/index.html',
  'blog/index.html',
  ...postPages,
  'changelog/index.html',
  '404.html',
];
const languageList = new Intl.ListFormat('en').format(app.languages.map(language => language.name));
const checkAppFacts = (file, source) => {
  const text = source.replace(/&nbsp;|&#160;|\s+/g, ' ');
  assert(!/weskcode@duck\.com/i.test(text), `${file}: old contact email`);
  assert(!text.includes('NeuroNook: Mood Journal'), `${file}: old App Store name`);
  for (const [found, version] of text.matchAll(/\b(?:iOS|iPadOS) (\d+(?:\.\d+)*)/g)) {
    assert.equal(version.replace(/\.0$/, ''), app.minimumOS, `${file}: "${found}" does not match minimumOS in app.json`);
  }
  for (const [found, price, period] of text.matchAll(/(\$\d+(?:\.\d+)?)(?:(?: a | per | ?\/ ?)(month|year))?/g)) {
    assert.equal(price, { month: app.plus.monthly, year: app.plus.yearly }[period], `${file}: "${found}" does not match the Plus prices in app.json`);
  }
  const { free, plus } = app.miniGames;
  for (const [found, count, tier] of text.matchAll(/(\d+) (?:(more|extra|free|Plus) )?(?:mini[- ])?games/gi)) {
    const allowed = !tier ? [free, plus, free + plus] : /free/i.test(tier) ? [free] : [plus];
    assert(allowed.includes(Number(count)), `${file}: "${found}" does not match miniGames in app.json`);
  }
  assert(!/\b(?:(?:is|only|available) in English\b(?!, Spanish)|English[- ]only\b)/i.test(text), `${file}: language list does not match app.json, expected "${languageList}"`);
  if (app.languages.filter(({ name }) => text.includes(name)).length > 1) {
    assert(text.includes(languageList), `${file}: language list does not match app.json, expected "${languageList}"`);
  }
  assert(!/\b(?:version |v)\d+\.\d/i.test(text.replace(/App screens from version \d+(?:\.\d+)*/g, '')), `${file}: say what the app does now, without a version number`);
};
const [firstArm, ...otherArms] = homeTest.arms;
const variants = otherArms.map(arm => `home/${arm}/index.html`);
const titles = new Set();
const descriptions = new Set();
const campaigns = new Set();
for (const file of [...pages, ...variants]) {
  const html = await read(`_site/${file}`);
  const isVariant = variants.includes(file);
  const isHome = isVariant || file === 'index.html';
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/s)?.[1];
  assert(title && titles.has(title) === isVariant, `${file}: title must be unique, or match / on a homepage variant`);
  assert(description && descriptions.has(description) === isVariant, `${file}: description must be unique, or match / on a homepage variant`);
  titles.add(title); descriptions.add(description);
  if (file !== '404.html') {
    assert(title.length <= 65, `${file}: title is too long for a search result`);
    assert(description.length <= 160, `${file}: description is too long for a search result`);
  }
  if (isHome) {
    const arm = isVariant ? file.split('/')[1] : firstArm;
    assert(html.includes('rel="canonical" href="https://neuronook.app/"'), `${file}: every homepage variant must be canonical to /`);
    assert(html.includes(`class="show show-${arm}"`), `${file}: wrong homepage variant`);
    assert(!/noindex/i.test(html), `${file}: noindex here could remove the homepage from search`);
    assert(html.includes('name="pause"'), `${file}: the animation needs a pause control`);
    assert(html.includes(`ct=home-${arm}&`), `${file}: download links must name the homepage variant`);
    assert.equal([...html.matchAll(/<img[^>]+src="\/assets\/v\/app-store-badge\.[0-9a-f]{8}\.svg"/g)].length, 1, `${file}: one official App Store badge required`);
    assert(!html.includes('class="apple-mark"'), `${file}: standalone Apple logo`);
  }
  assert(html.includes('name="apple-itunes-app" content="app-id=6745560129"'), `${file}: smart banner missing`);
  assert(html.includes('rel="canonical" href="https://neuronook.app/'), `${file}: canonical missing`);
  assert(html.includes('name="author" content="Wesley Keetch"'), `${file}: author meta missing`);
  assert(html.includes('rel="author" href="https://neuronook.app/about/"'), `${file}: author link missing`);
  for (const tag of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type']) {
    assert(html.includes(`property="${tag}"`), `${file}: ${tag} missing`);
  }
  assert(html.includes('name="twitter:card" content="summary_large_image"'), `${file}: twitter:card missing`);
  for (const tag of ['twitter:title', 'twitter:description', 'twitter:image', 'twitter:creator']) {
    assert(html.includes(`name="${tag}"`), `${file}: ${tag} missing`);
  }
  assert.equal((html.match(/<h1\b/g) || []).length, 1, `${file}: one h1 required`);
  assert(!/gmail\.com/i.test(html), `${file}: private contact address`);
  // The app repository generates the changelog text, which names old versions on purpose.
  checkAppFacts(file, file === 'changelog/index.html' ? html.replace(/<main[\s\S]*<\/main>/, '') : html);
  assert(!/\*\*[^*<>\n]+\*\*/.test(html), `${file}: raw Markdown bold marks`);
  const storeLinks = [...html.matchAll(/href="(https:\/\/apps\.apple\.com\/[^"]*id6745560129[^"]*)"/g)].map(match => match[1].replaceAll('&amp;', '&'));
  const [campaign, ...extraCampaigns] = new Set(storeLinks.map(link => new URL(link).searchParams.get('ct')));
  assert(/^[a-z0-9-]{1,30}$/.test(campaign || '') && !extraCampaigns.length, `${file}: App Store links need one campaign name per page`);
  assert(!campaigns.has(campaign), `${file}: campaign ${campaign} is already used by another page`);
  campaigns.add(campaign);
  assert.equal((html.match(COUNTER) || []).length, counter.on ? 1 : 0, `${file}: the counter must load once, or not at all when it is off`);
  assert.equal(html.includes('No analytics, cookies'), !counter.on, `${file}: the footer must tell the truth about the counter`);
  const withoutData = html.replace(/<script type="application\/ld\+json">[^<]*<\/script>/g, '').replace(COUNTER, '');
  assert(!/<script\b|<iframe\b|<embed\b|<style\b|\son\w+=/i.test(withoutData), `${file}: active or inline content`);
  assert(!/<\w[^>]*\sstyle\s*=/i.test(withoutData), `${file}: inline style attribute, which the CSP blocks`);
  const palRadios = html.match(/<input\b[^>]*\bname=["']?pal-[^>]*>/g) || [];
  assert(palRadios.every(radio => /\btabindex=["']?-1\b/.test(radio)), `${file}: a mascot tap radio must stay out of the Tab order`);
  assert(file !== 'index.html' || palRadios.length > 0, `${file}: the mascot tap radios are missing, so the Tab-order check has nothing to read`);
  const screenshotTargets = [...html.matchAll(/<button\b[^>]*\bcommandfor="(screenshot-[^"]+)" command="show-modal"[^>]*>/g)]
    .map(match => match[1]);
  const screenshotDialogs = [...html.matchAll(/<dialog\b[^>]*\bid="(screenshot-[^"]+)"[^>]*>/g)]
    .map(match => match[1]);
  assert.deepEqual([...new Set(screenshotTargets)].sort(), screenshotDialogs.sort(), `${file}: screenshot buttons must match unique dialogs`);
  if (isHome) {
    assert.equal(screenshotTargets.length, 11, `${file}: all homepage screenshots must enlarge`);
  }
  const isNoIndex = file === '404.html';
  assert.equal(html.includes('application/ld+json'), !isNoIndex, `${file}: structured data presence mismatch`);
  if (!isNoIndex) {
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)];
    assert.equal(scripts.length, 1, `${file}: expected one JSON-LD script`);
    const graph = JSON.parse(scripts[0][1])['@graph'];
    const types = graph.map(node => node['@type']);
    assert(types.includes('WebSite') && types.includes('Person') && types.includes('MobileApplication'), `${file}: missing base graph nodes`);
    const person = graph.find(node => node['@type'] === 'Person');
    assert.equal(person?.name, 'Wesley Keetch', `${file}: Person name mismatch`);
    if (!isHome) {
      assert(types.includes('BreadcrumbList'), `${file}: BreadcrumbList missing`);
    }
    if (postPages.includes(file)) {
      assert(types.includes('BlogPosting'), `${file}: BlogPosting missing`);
      assert(!html.includes('This is a placeholder.'), `${file}: placeholder copy must be removed`);
    }
    if (file === 'faq/index.html') {
      const faqNode = graph.find(node => node['@type'] === 'FAQPage');
      assert(faqNode && Array.isArray(faqNode.mainEntity) && faqNode.mainEntity.length >= 5, 'faq: FAQPage mainEntity missing');
      const answers = faqNode.mainEntity.map(item => item.acceptedAnswer.text).join(' ');
      for (const fact of [`iOS ${app.minimumOS}`, app.plus.monthly, app.plus.yearly, `first ${app.plus.freeDays} days`, languageList]) {
        assert(answers.includes(fact), `faq: "${fact}" from app.json is missing`);
      }
    }
  }
  for (const match of html.matchAll(/<(?:img|link)\b[^>]*(?:src|href)="([^"]+)"/g)) {
    assert(!/^https?:\/\//.test(match[1]) || match[0].includes('canonical') || match[0].includes('rel="author"'), `${file}: external asset ${match[1]}`);
  }
  for (const match of html.matchAll(/<img\b[^>]*>/g)) assert(/\balt="[^"]*"/.test(match[0]), `${file}: image missing alt`);
  for (const match of html.matchAll(/(?:href|src)="(\/[^"#]*)/g)) {
    const target = match[1].split('#')[0];
    if (!target) continue;
    assert(isLocalPath(target), `${file}: non-local link ${target}`);
    const disk = path.join('_site', target, target.endsWith('/') ? 'index.html' : '');
    await readFile(disk);
  }
  for (const match of html.matchAll(/\b(?:image)?srcset="([^"]+)"/g)) {
    for (const candidate of match[1].split(',')) {
      const target = candidate.trim().split(/\s+/)[0];
      assert(isLocalPath(target), `${file}: non-local srcset ${target}`);
      await readFile(path.join('_site', target));
    }
  }
}
// Archive integrity and current/legacy parity remain separate from editorial wording.
const archivedOriginals = {"privacy-original.md": "7cc0cae4a8faa6359d704111ade33f4482597794fe4165c7115e6f600d0d3645", "support-original.md": "be0fc4e3a14e5d0c44db96aa3fcb5837bbaf82f6c7921561db6fe0b0fe28d8ef"};
for (const [file, sha256] of Object.entries(archivedOriginals)) {
  assert.equal(createHash('sha256').update(await readFile(`legacy/${file}`)).digest('hex'), sha256, `${file}: archived original changed`);
}
const markdownBody = text => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n(?:\r?\n)?/, '');
for (const [file, destination] of [['index.md', 'privacy'], ['support/index.md', 'support']]) {
  const legacy = await read(file);
  assert(legacy.includes(`redirect_target: https://neuronook.app/${destination}/`));
  assert.equal(markdownBody(legacy), markdownBody(await read(`src/${destination}/index.md`)), 'legacy fallback must match the current published text');
}
const policy = await read('_site/privacy/index.html');
assert(policy.includes('<th scope="col" role="columnheader">Service</th>') && policy.includes('<th scope="col" role="columnheader">Information and purpose</th>'), 'privacy service table must retain semantic headers');
for (const service of ['WeatherKit', 'RevenueCat', 'App Store', 'App Lock']) assert(policy.includes(service), `privacy: missing ${service} disclosure`);
assert((await read('_config.yml')).includes('  - legacy/**\n'), 'exclude archived contents without hiding the legacy.html layout');
const legacyLayout = await read('_layouts/legacy.html');
assert(legacyLayout.includes('{% if site.redirects_enabled %}<meta http-equiv="refresh" content="0; url={{ page.redirect_target }}">'));
assert(legacyLayout.includes('rel="canonical" href="{{ page.redirect_target }}"'));
assert(legacyLayout.includes('<meta name="referrer" content="no-referrer">'), 'legacy layout missing no-referrer meta');
assert((await read('_config.yml')).includes('redirects_enabled: true'), 'legacy redirects must stay enabled after domain activation');
for (const route of ['privacy', 'support', 'website-privacy']) {
  const html = await read(`_site/${route}/index.html`);
  assert(html.includes('href="mailto:support@neuronook.app"') && html.includes('>support@neuronook.app</a>'), `${route}: contact email must remain visible and usable`);
}
assert((await read('_site/support/index.html')).includes('href="/privacy/"'), 'support privacy link must reach the moved policy');
const { androidNote } = JSON.parse(await read('src/_data/site.json'));
for (const file of ['index.html', 'home/b/index.html', 'adhd/index.html', 'blog/welcome/index.html']) {
  const shown = (await read(`_site/${file}`)).includes('class="soon-badge"');
  assert.equal(shown, Boolean(androidNote), `${file}: the Android badge must follow androidNote in site.json`);
}
const sitemap = await read('_site/sitemap.xml');
for (const route of [
  '/',
  '/adhd/',
  '/about/',
  '/faq/',
  '/updates/',
  '/privacy/',
  '/support/',
  '/website-privacy/',
  '/terms/',
  '/blog/',
  '/blog/welcome/',
  '/blog/apps-for-adhd-mood-check-ins/',
  '/blog/why-blank-page-journals-fail-adhd/',
  '/blog/top-youtube-channels-and-podcasts-for-adhd-and-autism/',
  '/blog/what-is-neuronook-mood-journal-you-play/',
  '/blog/daily-check-in-questions-to-ask-yourself/',
  '/blog/start-a-mood-journal-when-you-hate-writing/',
  '/blog/private-mood-tracker-no-account/',
  '/blog/mood-tracking-when-you-cannot-name-the-feeling/',
  '/blog/gamified-mood-journal-what-helps/',
  '/blog/self-care-apps-without-streaks/',
  '/blog/log-state-of-mind-iphone/',
  '/blog/mood-tracker-widget-iphone/',
  '/blog/google-sheets-mood-tracker/',
  '/blog/get-back-into-journaling/',
  '/changelog/',
]) {
  assert(sitemap.includes(`https://neuronook.app${route}</loc><lastmod>`), `sitemap missing route or lastmod: ${route}`);
}
assert(!sitemap.includes('404.html') && !sitemap.includes('/home/'), 'sitemap must list only real pages');
assert((await read('_site/feed.xml')).includes('<guid>https://neuronook.app/blog/welcome/</guid>'));
assert((await read('_site/feed.xml')).includes('<author>support@neuronook.app (Wesley Keetch)</author>'));
assert((await read('_site/robots.txt')).includes('Sitemap: https://neuronook.app/sitemap.xml'));
const llms = await read('_site/llms.txt');
assert(llms.includes('Wesley Keetch') && llms.includes('https://neuronook.app/adhd/'), 'llms.txt missing core references');
assert(llms.includes(languageList), 'llms.txt missing the language list');
checkAppFacts('llms.txt', llms);
checkAppFacts('LICENSE', await read('LICENSE'));
checkAppFacts('feed.xml', await read('_site/feed.xml'));
assert.equal(await read('_site/_headers'), await read('src/_headers'));
const securityTxt = await read('_site/.well-known/security.txt');
assert(securityTxt.includes('Contact: mailto:support@neuronook.app'), 'security.txt missing contact email');
assert(securityTxt.includes('Canonical: https://neuronook.app/.well-known/security.txt'), 'security.txt missing canonical URL');
assert(securityTxt.includes('Expires:'), 'security.txt missing expiry');
const headers = await read('_site/_headers');
assert(headers.includes('X-Frame-Options: DENY'), 'headers missing X-Frame-Options');
assert(headers.includes('Cross-Origin-Resource-Policy: same-origin'), 'headers missing CORP');
assert(headers.includes('! Access-Control-Allow-Origin'), 'headers must detach global wildcard CORS');
for (const corsPath of ['/feed.xml', '/sitemap.xml', '/robots.txt', '/llms.txt', '/.well-known/*']) {
  assert(headers.includes(`${corsPath}\n  Access-Control-Allow-Origin: *`), `headers missing wildcard CORS for ${corsPath}`);
}
const hstsLine = headers.match(/^\s*Strict-Transport-Security:.*$/m)?.[0] || '';
assert(hstsLine.includes('max-age=31536000; includeSubDomains') && !hstsLine.includes('preload'), 'headers HSTS must match live Cloudflare policy without preload');
assert(!headers.includes("img-src 'self' data:") && headers.includes("script-src 'self'; object-src 'none'; connect-src 'self';"), 'headers CSP must stay tightly scoped');
assert(!headers.includes('interest-cohort'), 'headers must not use retired interest-cohort');
const previewRule = 'https://:project.pages.dev/*\n  X-Robots-Tag: noindex';
assert(headers.includes(previewRule), 'the pages.dev copy of the site must stay out of search');
assert(!/noindex|\/home/i.test(headers.replace(previewRule, '')), 'headers must not hide any page on neuronook.app');
const assets = await readdir('_site/assets');
assert.deepEqual(assets.filter(name => /\.(?:js|mjs)$/.test(name)), ['count.js'], 'the counter must be the only script');
const counterCode = await read('_site/assets/count.js');
assert(!/cookie|localStorage|sessionStorage|indexedDB|caches|https?:/i.test(counterCode.replace(/^\s*\/\/.*$/gm, '')), 'the counter must store nothing and contact no other site');
const pageHeaders = headers.split(/\n(?=\S)/)[0].trimEnd();
const copied = Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`);
assert.deepEqual(copied, pageHeaders.split('\n').slice(2), 'Functions must send the same security headers as _headers');
assert.deepEqual(JSON.parse(await read('_site/_routes.json')).include, ['/', '/count', '/stats', '/subscribe', '/confirm', '/unsubscribe'], 'Functions must run on the documented addresses only');
for (const formPage of ['index.html', 'updates/index.html']) {
  const formHtml = await read(`_site/${formPage}`);
  assert(formHtml.includes('action="/subscribe"'), `${formPage}: email signup form missing`);
  assert(formHtml.includes('value="android"') && formHtml.includes('value="ios"'), `${formPage}: both Android and iOS list checkboxes required`);
}
assert(!assets.includes('screenshots.json'), 'internal screenshots.json must not be published in _site/assets');
const pkg = JSON.parse(await read('package.json'));
assert.deepEqual(Object.keys(pkg.devDependencies), ['@11ty/eleventy']);
console.log(`PASS: ${pages.length} pages, ${variants.length} homepage variants, local links/assets, approved policy/support, legacy redirects, SEO metadata, JSON-LD, llms.txt, RSS, sitemap, robots and headers`);
