# SEO plan

Started December 10, 2026. The aim is to have neuronook.app found for questions that do not contain the app's name. `docs/seo-changelog.md` records what changed and when.

This repository is public. Keep names of other apps, outreach lists and account details out of it.

## Where we start

- On December 10, 2026, the app did not appear in the first ten App Store results for any non-brand query we checked.
- The site is healthy: every page answers over HTTPS, `www` redirects to the main address, and missing pages return a real 404. It had few pages that answer a general question.
- Many "best app" searches return lists written by other sites. A page of ours is unlikely to outrank those lists.
- We have no search-volume numbers. Search Console will supply the first real ones.

The winnability scores below are judgment, from 1 (closed to a small site) to 5 (open). They are based on who ranks today, read through a search tool that does not match Google exactly.

## One main query per page

Two pages must not chase the same query.

| Page | Main query | Winnability |
| --- | --- | --- |
| `/` | private mood journal app for iPhone | 3 |
| `/adhd/` | mood journal for ADHD | 3 |
| `/blog/private-mood-tracker-no-account/` | private mood tracker no account; journal app that works offline | 4 |
| `/blog/gamified-mood-journal-what-helps/` | gamified mood tracker; cozy mood tracker | 4 |
| `/blog/mood-tracking-when-you-cannot-name-the-feeling/` | mood tracker for autism or alexithymia | 3 |
| `/blog/apps-for-adhd-mood-check-ins/` | best journal app for ADHD | 3 |
| `/blog/start-a-mood-journal-when-you-hate-writing/` | how to start a mood journal if you hate writing | 3 |
| `/blog/daily-check-in-questions-to-ask-yourself/` | daily self check-in questions | 3 |
| `/blog/why-blank-page-journals-fail-adhd/` | why can't I journal with ADHD | 3 |
| `/blog/what-is-neuronook-mood-journal-you-play/` | NeuroNook app | brand |
| `/faq/`, `/about/`, `/privacy/`, `/support/`, `/changelog/` | brand questions only | brand |
| `/blog/top-youtube-channels-and-podcasts-for-adhd-and-autism/` | ADHD YouTube channels and podcasts | 2 |
| `/blog/welcome/` | none | none |

## Changes

| Change | Target | Expected effect | Effort | Risk |
| --- | --- | --- | --- | --- |
| Shorter, distinct titles and descriptions | every page | Clearer results and more clicks for the same rank | Small | A changed title can move a rank either way |
| Three guides that help a reader who never installs the app | the 3 and 4 scores above | New pages that can rank | Medium | Health wording needs the owner's approval |
| Links between notes, `/adhd/` and the guides | guide queries | Search engines find the new pages sooner | Small | Low |
| Corrected app facts (versions, devices, storage) | brand and FAQ queries | The site and the App Store say the same thing | Small | Must change again when 1.1 ships |
| `MobileApplication`, `FAQPage`, `BlogPosting` and `BreadcrumbList` data | brand and notes | Search engines read the facts correctly. Rich results are not promised | Small | Low |
| `noindex` on the `pages.dev` copy | all | One address per page in search | Small | Low. A check keeps it off the main site |
| One App Store campaign name per page | none | App Store Connect shows which pages lead to downloads | Small | Low |
| Animated homepage with three options | `/` | More downloads per visit | Large | Weight and motion. The page has a Pause button and follows Reduce Motion |

## App Store campaign links

The `storeLink` filter in `eleventy.config.js` builds each link from the page's `ct` value. `npm run check` fails if two pages share a campaign name.

App Store Connect needs a provider number in the link before it reports a campaign. To get it, open the app in App Store Connect, then **Analytics → Campaigns**, and create one campaign link. Copy the number after `pt=` into `appStoreProvider` in `src/_data/site.json`. A campaign appears in the report after at least five people download through it.

## Search Console and Bing

Both need the owner. Neither puts a tag or a script on the site.

1. In Google Search Console, add a **Domain** property for `neuronook.app`.
2. Copy the TXT record it shows. In Cloudflare, add it to the `neuronook.app` zone at the name `@`. Change no other record.
3. Select **Verify** in Search Console.
4. Open **Sitemaps** and submit `https://neuronook.app/sitemap.xml`.
5. In Bing Webmaster Tools, choose **Import from Google Search Console**.

Keep the TXT record. Google checks it again from time to time.

## Every four weeks

1. Export queries and pages from Search Console. Look for queries in positions 8 to 20: those pages are closest to the first page.
2. Run the App Store rank script in the market database (`scripts/fetch_search_rank.py`) and save the dated result there.
3. Compare App Store campaign downloads by page.
4. Add one line to `docs/seo-changelog.md`, even if the line says that nothing moved.
5. Change at most one thing per page, then wait four weeks. Otherwise you cannot tell what worked.

Judge the new guides after about three months. A new page on a small site is slow to settle.

## Lines to change when version 1.1 ships

The live App Store version is 1.0, and the site says so. On the day 1.1 is released, update:

- `src/faq.md`: devices, price, subscription and storage answers
- `src/llms.njk`: the Platforms line and the "Coming in version 1.1" line
- `src/_data/jsonLd.js`: `operatingSystem` and `featureList`
- `src/adhd.md`: step 4, the free core paragraph and the notification bullet
- `src/_includes/home.njk`: the games note and the trust cards
- `src/blog/posts/welcome.md`: the last section
- `src/blog/posts/what-is-neuronook-mood-journal-you-play.md`: the free and Plus section and the "who" section
- `src/blog/posts/start-a-mood-journal-when-you-hate-writing.md`: the last section
- `src/blog/posts/daily-check-in-questions-to-ask-yourself.md`: the Plus line
- `src/blog/posts/top-youtube-channels-and-podcasts-for-adhd-and-autism.md`: the last section
- `src/blog/posts/private-mood-tracker-no-account.md`: "Version 1.1 is not on the App Store yet"
- `src/blog/posts/gamified-mood-journal-what-helps.md`: the last section

Add French to the language lists if 1.1 ships with it.

## Not planned

- Pages that compare NeuroNook with a named app, or names of other apps in titles, headings, descriptions, alt text or addresses.
- Bought links, reviews that are not real, and pages written only for a search engine.
