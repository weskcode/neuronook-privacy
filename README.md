# NeuroNook website

An Eleventy site for https://neuronook.app. The pages use no cookies, external fonts, embeds, or CDN assets. The only client-side script is our own visit counter, `src/assets/count.js`. Small Cloudflare Pages Functions pick the homepage option, store the counts, show the results, and run the double opt-in Android waitlist and iOS email list. `docs/website-counter.md` and `docs/email-lists.md` cover setup, limits and kill switches. Eleventy is the only direct dependency.

## Build locally

Use Node.js 22 or later.

```sh
npm ci
npx @11ty/eleventy
npm run check
npm test
```

`npm test` covers the asset filter, the CSS minifier, the Functions, and the site checks in a temporary folder. Output is written to `_site/`. `npm start` runs Eleventy's local development server; its development reload script is never part of the production build.

## Cloudflare Pages settings

| Setting | Value |
| --- | --- |
| Repository | `weskcode/neuronook-privacy` |
| Production branch | `main` |
| Framework preset | Eleventy, or None with the values below |
| Root directory | Repository root (leave blank) |
| Build command | `npx @11ty/eleventy` |
| Build output directory | `_site` |
| Environment variable | `NODE_VERSION=22` |
| Functions | `functions/`, on `/`, `/count`, `/stats`, `/subscribe`, `/confirm` and `/unsubscribe` only (`src/_routes.json`) |
| Counter and private dashboard | [Production bindings and Cloudflare Access setup](docs/website-counter.md#set-up-counting-and-owner-access) |
| Email lists (Android waitlist & iOS updates) | [D1 database, Resend domain and secrets setup](docs/email-lists.md#setup-steps-owner-action-at-launch) |
| Ads dashboard for the owner (`/stats?view=ads`) | [D1 database setup and use](docs/ads-dashboard.md) |

Leave Cloudflare Web Analytics, Zaraz, Rocket Loader, Email Address Obfuscation, Auto Minify JavaScript (if available), and every other script-injecting feature disabled. Do not enable challenges for ordinary visitors. Serve every other address directly from the static output, including `_headers` and `404.html`. No GitHub Actions workflow is needed.

### Connect neuronook.app

1. Confirm the existing `neuronook.app` zone is in the same Cloudflare account as the Pages project. The domain is already registered at Cloudflare. Inspect only this domain and preserve existing DNS records, including mail records.
2. In **Workers & Pages → the Pages project → Custom domains → Set up a domain**, add `neuronook.app`. Cloudflare creates the apex CNAME to the project's assigned `<project>.pages.dev` hostname using CNAME flattening. Associate the domain in Pages before adding DNS records manually.
3. Wait for the domain and HTTPS certificate to become active. Confirm `/`, `/privacy/`, `/support/`, `/blog/`, `/changelog/`, `/feed.xml`, and an unknown URL. Check the response headers and confirm the Network panel shows only same-origin assets with no cookies.
4. Keep GitHub Pages enabled on `main`, root `/`, with no custom domain. This PR preserves the full old privacy and support pages. Their shared Jekyll layout has the canonical URLs and a meta-refresh gated by `redirects_enabled`, initially `false`. Merge the site PR only with owner approval, then let Cloudflare build `main` and verify the custom domain. The old pages keep serving their original content throughout this setup.
5. Only after both new destination pages return successful HTTPS responses, prepare a separate activation PR changing `_config.yml` to `redirects_enabled: true`. Get owner approval to merge that activation PR. This enables meta-refresh redirects at the old GitHub Pages root and `/support/` while retaining the full original content as fallback. Verify both legacy URLs afterward. Do not enable the switch before the new domain is live.
6. Check the visible email links on Support and Privacy and confirm no `/cdn-cgi/` scripts, email-obfuscation markup, third-party analytics, cookies, or third-party requests were injected. A CSP that blocks injected scripts does not replace turning the injection features off.

### Launch gate and account settings

Phase 1 ends with the source PR and a design preview. Do not create or change Cloudflare resources until the owner says `launch`. A merge still needs approval naming the exact PR. Do not touch other domains or projects, enable paid features, change billing, buy anything, or create a broad API token.

After the launch gate, configure only `neuronook.app`: production branch `main`; grant the GitHub app access only to this repository; add both apex and `www`; redirect `www` to apex with a 301 Redirect Rule; use Full (strict), Always Use HTTPS, TLS 1.2 minimum, TLS 1.3, HSTS with subdomains and no preload; enable DNSSEC; keep Bot Fight Mode off because it can inject JavaScript. Do not add visitor-challenge WAF rules. Confirm that all script-injecting features listed above remain off.

Before changing Email Routing for `support@neuronook.app`, confirm its destination inbox. Use the SPF record Cloudflare requires for routing and a single DMARC TXT record of `v=DMARC1; p=reject;`. Never publish two SPF records at one hostname: an SPF of only `v=spf1 -all` conflicts with a routing SPF that authorizes Cloudflare. Confirm whether routing accepts a deny-all sending policy before choosing the final record. The whole site publishes `support@neuronook.app`. The shared value is `email` in `src/_data/site.json`. Keep any forwarding destination private. Custom-domain outgoing replies are not configured yet: do not reply from the private destination or claim a safe reply path is verified.

Cloudflare configuration and DNS activation are deployment steps; this repository does not publish or alter DNS by itself. After activation, check every live page, redirects, actual HTTPS headers, third-party requests, cookies, console errors and Lighthouse again. App Store Connect URLs have not been changed.

References: [Eleventy on Cloudflare Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-an-eleventy-site/), [custom domains and apex DNS](https://developers.cloudflare.com/pages/configuration/custom-domains/), [static response headers](https://developers.cloudflare.com/pages/configuration/headers/).

## Edit content

- Landing page: the markup is in `src/_includes/home.njk`. `src/index.njk` builds one copy for each homepage option in `src/_data/homeTest.js`; the first option is `/`. Animation: `src/_includes/scene.njk` and `src/assets/scene.css`. Mascots that react to a tap: `src/_includes/pal.njk`, styled in `scene.css`. Shared styles: `src/assets/site.css`.
- App Store links: set `ct` in the page's front matter. See `docs/seo-plan.md` for the main query of each page and the lines to change when the app ships a new version.
- Privacy and support: `src/privacy/index.md`, `src/support/index.md`. The approved table-first rewrite is mapped against the original disclosures in `docs/privacy-disclosures.md`. Original documents remain archived in `legacy/`; current and legacy fallback bodies stay identical. Both use the public support alias. The support page’s `../` privacy link works in the legacy fallback and renders as `/privacy/` on the new site.
- Blog: add Markdown files in `src/blog/posts/` with `title`, `description`, and `date` front matter. The directory data supplies the layout, collection, and URL. The index, RSS summaries, and sitemap update on build.
- Changelog: `src/changelog.md` is generated. Edit `CHANGELOG.md` in the NeuroNook app repository, then run its `Scripts/sync-changelog.sh <this-checkout>`. Do not edit this copy by hand.
- App facts: the store name, minimum iOS version, languages, mini-game counts and Plus prices are in `src/_data/app.json`. Change them there first, then run `npm run build` and `npm run check`. The check stops at the first page with an old fact, so fix that page and run it again until it passes.
- Shared metadata: `src/_includes/base.njk` and `src/_data/site.json`.

Keep all assets local. See `ASSETS.md` for screenshot provenance and Apple's badge source. `npm run check` checks output links, metadata, no active content except the counter, and archived original integrity and current/legacy copy consistency. Lighthouse and responsive browser checks should also run when changing templates or CSS; their tools are not site dependencies.

## Rights

This repository is public so that anyone can read how the site works. It is not open source. The name, art, screenshots, text and code are all rights reserved, except for the uses that the terms page allows; see [LICENSE](LICENSE) and the site's [terms of use](https://neuronook.app/terms/). The Quicksand font keeps its own license in `src/assets/fonts/OFL.txt`.
