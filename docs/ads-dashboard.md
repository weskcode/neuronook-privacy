# Ads dashboard

`https://neuronook.app/stats?view=ads` shows the ad plan, the readings and the next tasks. It is part of the `/stats` page, so Cloudflare Access and the signed owner check protect it in the same way.

The page records and guides. It does not connect to an ad network. It cannot start, pause or change a campaign, and it cannot spend money.

## What it stores

One table, `ad_plans`, in its own D1 database (`ADS_DB`). Each save adds a version of one channel's plan (`apple`, `meta` or `tiktok`). No version is changed or deleted, so you can restore any of the last 20 versions from the page.

The plan holds campaigns, budgets, stop rules, readings, tasks, notes and links. Do not put names, emails or payment details in it. Never commit a real plan to this repository, because the repository is public. `scripts/ads.test.mjs` uses invented data only.

## What you can do on the page

| Form | Result |
| --- | --- |
| Add a reading | Saves spent, views, taps and downloads for one or more campaigns. Type the totals since each campaign started. |
| Record a campaign change | Saves a status or daily budget that you already changed on the ad site. |
| Done | Closes a task. |
| Add a note or a decision | Saves dated text. |
| Restore an earlier version | Copies an older version to the top of the list. |
| Import the plan | Adds a plan from the market research dashboard. |
| Download the ads plan (JSON) | Saves all channels in the same format. |

An import keeps the readings, notes and finished tasks that are already on the page. The page saves nothing and lists the differences if the file does one of these:

- It changes a limit, an approval, a date, a status, a budget, a bid or a stop rule.
- It adds or removes a campaign.
- It closes, moves, rewords or removes an open task.
- It changes or removes a rule or an approval item.
- It has a reading that does not agree with a reading on the page.

Tick the box to accept the file. A campaign that is not in the file, but has readings, then stays on the page as ended. The version before the import stays in the list, so you can restore it.

A plan with more than about 1,000 readings can need more than 10 ms of processor time to import. That is the limit for each request on the free Cloudflare plan. If an import fails with a Cloudflare error, remove old readings from the file.

Each form works only for the version that it was made from. If you refresh after a save, or use an old tab, the page saves nothing and shows the current plan.

**Needs attention now** lists these cases:

- Spending reached the watch amount, the stop amount or the limit.
- Money that is not approved is spent, or a campaign is marked as running with it.
- A running campaign used its total budget.
- A running campaign is over its limit for each download, or has many taps and no downloads.
- A running campaign has no new reading for more than 4 days, or its end date passed.
- An open task is late.

The page checks these cases only when you open it. It sends no message.

## Set up

Each step changes Cloudflare, so each step needs the owner. Until step 3, the Ads page says that it is not set up. The rest of `/stats` works.

1. In Cloudflare **Storage & Databases → D1**, create the database `neuronook-ads`.
2. Open its console and run `functions/ads-schema.sql`.
3. In the Pages project, open **Settings → Bindings** (Production). Add a D1 binding named `ADS_DB` that points to `neuronook-ads`. Leave Preview without it.
4. Redeploy the current version.
5. Open `https://neuronook.app/stats?view=ads` in a signed-out browser. It must ask for an Access sign-in and show no numbers.
6. Sign in. Import the plan from the market research dashboard (**Ads → Copy the ads plan**).

## Turn it off

Remove the `ADS_DB` binding and redeploy. The data stays in D1.
