# Website counter

A small first-party counter for neuronook.app. It answers three questions: which pages people open, where they come from, and which page or homepage option leads to more App Store taps. The public explanation is `src/website-privacy/index.md`. Keep the two in step.

Without the production D1 binding, `/count` returns 204 and stores nothing. The homepage options can still rotate. The dashboard requires a Cloudflare Access sign-in for the owner.

## What it stores

One D1 table, `counts(day, kind, name, n)`. Each row is a daily total.

| Kind | Name | When it goes up |
| --- | --- | --- |
| `page` | path of a page that exists, without the query string | a page is opened |
| `referrer` | host name, or `other` after 100 different names in one day | the same view, if an outside site is known |
| `country` | two-letter code from Cloudflare | the same view |
| `device` | `phone`, `tablet` or `computer` | the same view |
| `option` | `a`, `b` or `c` | the same view, on `/` only |
| `tap-page` | path | the first App Store tap on an opened page |
| `tap-option` | `a`, `b` or `c` | the same tap, on `/` only |

There is no cookie, browser storage, visitor ID, hash or stored IP address. The browser's user agent is read for the robot check and the device kind, then dropped. Rows older than two years are deleted by the next counted view or tap. If the counter is off, or nobody visits, nothing is deleted. Delete the database when you stop using it.

The rows are not linked to each other. On a day with a single visit, that day's rows still describe that visit, so the public page says so.

The script and the server both stop on Global Privacy Control and Do Not Track.

## What the numbers cannot tell you

- They are views, not people. A reload counts again.
- Moves between our own pages send no referrer, so "no site name" means a direct visit, a move inside the site, or an app that hides it.
- A tap is not an install. App Store Connect can show first-time downloads for each campaign name, but only after `appStoreProvider` is filled in (see `docs/seo-plan.md`).
- Taps on Apple's Smart App Banner cannot be seen by a web page.
- `/count` is a public address, so someone could send false numbers. It accepts only pages that exist and at most 100 new site names a day, so the table cannot fill up. The rate-limiting rule in the setup steps slows down one busy sender. If a day on `/stats` looks wrong, do not trust a decision that includes it.

## Why our own counter

Checked December 10, 2026. Sizes are the compressed script.

| Tool | Cookies | IP address | Size | Cost | Data location | App Store taps | Respects DNT and GPC |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Our own (chosen) | none | not stored, not hashed | 0.9 KB | $0 inside the free limits | Cloudflare D1 | yes, for each option | both |
| Cloudflare Web Analytics | none | not documented on the pages we read | 10.2 KB | $0 | not documented on the pages we read | no | neither found in the script |
| GoatCounter | none | kept in memory with the browser name for up to 8 hours | 3.4 KB | $0 for reasonable use | Finland and Germany | yes | neither found in the script |
| Plausible | none | daily hash with the browser name | 1.5 KB | from $9 a month | EU | yes | neither found in the script |
| Umami, self-hosted | none | hashed into a session ID | 4.2 KB | a server and PostgreSQL | your server | yes | DNT only |

Every vendor that takes a position says its tool usually needs no consent banner. That is the vendor's view, not a ruling. Rules differ by country. UK guidance asks for a simple way to object in addition to browser settings, which this site does not have yet. This note is not legal advice.

## Set up counting and owner access

Make these changes in the NeuroNook Cloudflare project. Use the Production environment for the D1 binding and Access settings.

1. In **Storage & Databases → D1**, find `neuronook-counts`. If the database does not exist, create it and run `functions/schema.sql` in its console. Preserve any existing database and totals.
2. In the Pages project, open **Settings → Bindings**. Confirm the D1 binding is named `STATS_DB` and points to that database.
3. In **Zero Trust → Access controls → Applications**, add a [self-hosted application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/). Protect only `neuronook.app/stats`. Use one **Allow** policy whose **Include** rule lists only your exact sign-in email. Choose a login method for that account. Keep any **Bypass** policy and public path override off this application.
4. In the Pages project's **Settings → Variables and Secrets**, set `STATS_ACCESS_TEAM` to your full team origin, such as `https://example.cloudflareaccess.com`, without a trailing slash. Set `STATS_ACCESS_AUD` to the [application's AUD tag](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/). Store `STATS_OWNER_EMAIL` as a secret. Use the exact verified address from the Access identity provider. These settings replace `STATS_PASSWORD`.
5. In **Settings → Runtime**, set Functions to **Fail open** so the static site stays up at the daily free limit. The dashboard has no static copy.
6. In the neuronook.app zone, check whether a rate-limiting rule covers `/count`. If your plan and rule allocation permit it, use a rule that blocks an IP address after 20 requests to that path in 10 seconds.
7. After the owner-approved merge deploys, open `https://neuronook.app/stats` in a signed-out browser. It must ask for an Access sign-in without showing any totals. Sign in with your approved email and confirm the dashboard loads. Check that another account is denied. The public homepage should still load without a sign-in. If you add the environment settings after the deploy, redeploy before you check.
8. Check `/stats` on the Pages host, previews, and older production deployment URLs. The current build serves the dashboard only on `neuronook.app`. If an older deployment still offers the password sign-in, restrict access to that deployment. Once the new sign-in works and no old dashboard is accessible, remove the unused `STATS_PASSWORD` secret from the project settings if it exists.

Leave the Preview environment without these settings. The dashboard also rejects requests on hosts other than `neuronook.app`. The Function checks the [signed Access token](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) before it reads D1.

The free plan allows 100,000 Function requests and 100,000 written rows each day. A view writes up to five rows, so the row limit is reached first, at about 20,000 views a day.

## Choose a homepage

Everyone gets the same option during one UTC hour, and the order shifts each day. Search engines get the same page as people. All three options name `/` as the canonical address.

`/stats` decides after 21 full days and 2,000 views for each option. A day counts if people saw all three options on it. Days with the counter off do not count, and neither does the launch day, because it is incomplete. The decision then freezes.

The rule compares the options day by day (a Wilcoxon signed-rank test on the daily tap rates). An option wins only if it does better than each of the others on more days, by more, than luck usually explains. One busy day counts as one day, however many visits it brings. In 2,000 simulated tests of three equal options, it named a false winner in at most 0.3% of the runs, with and without a burst of 2,000 views. If two options stay close, `/stats` says so and names any option that is clearly worse.

The price is patience. With few visits, the test can take months or end without a winner.

To finish, set `arms` in `src/_data/homeTest.js` to the winner, for example `['b']`. Use new letters for the next test.

## Kill switch

| To stop | Do this |
| --- | --- |
| The counter and the rotation | Set `on` to `false` in `src/_data/counter.js` and deploy. The script tag and the footer link go away, the footer says "No analytics" again, `/count` stores nothing, and everyone gets the first homepage option. |
| Only the rotation | Leave one letter in `arms` in `src/_data/homeTest.js` and deploy. |
| Everything, in code | `git revert` the commit named "Point the app privacy policy to the website privacy page", then the commit named "Add a cookieless visit counter and homepage rotation", and deploy. The site is static again. The pages `/home/b/` and `/home/c/` stay, and name `/` as their canonical address. |
| Storage, without a deploy | Remove the `STATS_DB` binding and redeploy the current version from the Cloudflare dashboard. |

To delete the numbers, delete the D1 database.

## App privacy policy and App Store label

The counter runs only on the website. Apple's privacy label covers data collected from the app, so the label stays as it is. Do not open a page of this site inside an in-app web view: that would put the script inside the app.

The app's policy at `/privacy/` links to Website privacy for the collection and retention details. The current wording appears in the "This website" section before the contact section:

> ## This website
>
> This policy covers the app. Our website, neuronook.app, uses its own cookieless counter. It keeps daily totals of page views, the linking site, country, kind of device and App Store taps for two years. It stores no IP address and no visitor ID. See [Website privacy](https://neuronook.app/website-privacy/).

The section is in `src/privacy/index.md` and `index.md` here. The copies in the app repository (`Docs/PRIVACY_POLICY.md` and `PrivacyPolicyView`) get it with the next app build.
