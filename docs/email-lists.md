# Email lists (Android waitlist & iOS updates)

A first-party double opt-in email system for `neuronook.app` supporting two lists:

- **Android waitlist** (`android`): launch announcement and optional early Android beta note.
- **iOS & app updates** (`ios`): occasional release notes, new games, and updates for iPhone and iPad.

The public signup form uses plain HTML (`<form method="post" action="/subscribe">`) with zero client-side scripts, zero cookies, and zero third-party embeds. The public privacy explanation lives in `src/website-privacy/index.md#email-lists`. Keep code and policy in step.

Nothing sends or stores email addresses until the owner creates the Cloudflare D1 database, Resend sending domain, and Pages secrets below. Without them, `/subscribe`, `/confirm`, and `/unsubscribe` fail closed with a clean 503 page.

## How it works

1. A visitor enters their email and checks **Android waitlist**, **iOS & app updates**, or both on `/` or `/updates/`.
2. `POST /subscribe` enforces same-origin headers, a 4 KB streaming body cap, an `inert` honeypot field, email normalization (lowercasing the address), and D1 rate limits:
   - **Per-IP daily cap:** 5 confirmation sends per day (keyed by a daily-salted HMAC-SHA256 hash in `rate_limits`; no raw IP is stored, and prior days are purged automatically).
   - **Global daily cap:** 80 confirmation sends per day (protecting Resend's 100/day free tier and sender reputation).
   - **Atomic per-email cooldown:** 5 minutes, claimed atomically in D1 before calling Resend so concurrent POSTs cannot double-send.
   - **Pending cleanup:** Unconfirmed (`pending`) rows older than 7 days are automatically deleted.
3. The function signs a 48-hour HMAC-SHA256 token (carrying `iat` and `exp`) and calls Resend to send a confirmation link to `/confirm?token=...` on `SITE_ORIGIN` (`https://neuronook.app` by default, never a preview hostname).
4. `GET /confirm?token=...` shows a one-button confirmation form (`POST /confirm`) so corporate email link scanners cannot auto-confirm an address.
5. `POST /confirm` verifies the row still exists, rejects tokens issued before a later unsubscribe, and marks the chosen list(s) confirmed in `EMAIL_DB` while preserving any other list the subscriber already confirmed.
6. Every broadcast email sent from `/stats` includes a 180-day signed RFC 8058 `List-Unsubscribe` header and footer link pointing to `/unsubscribe?token=...`.
7. `GET /unsubscribe?token=...` shows a one-click button (`POST /unsubscribe`), and `POST /unsubscribe?token=...` handles RFC 8058 one-click mail-client unsubscribes directly. Unsubscribing clears `last_sent_at` so someone who changes their mind can re-subscribe immediately.

## Data model

Dedicated Cloudflare D1 database (`EMAIL_DB`), separate from `STATS_DB` (`neuronook-counts`), created with `functions/email-schema.sql`:

- `subscribers`:
  - `email` (PRIMARY KEY, lowercased)
  - `android`, `ios` (`0` or `1` — confirmed memberships)
  - `status` (`pending`, `confirmed`, `unsubscribed`)
  - `pending_android`, `pending_ios` (`0` or `1` — unconfirmed requests, preserving existing confirmed lists)
  - `created_at`, `confirmed_at`, `updated_at`, `last_sent_at`, `unsubscribed_at` (ISO-8601 UTC timestamps)
- `rate_limits`:
  - `day`, `bucket`, `n` — ephemeral daily send counters (`global` and `ip:<hash>`), automatically purged the next day.

## Setup steps (owner action at launch)

Each step changes Cloudflare or Resend, so each requires the owner. You may merge the PR first (the site serves clean 503 responses on `/subscribe` until configured) or set up steps 1 to 5 first so signups work immediately on deploy. Redeploy after adding bindings or secrets.

1. **Create a dedicated D1 database:** In Cloudflare **Storage & Databases → D1**, create `neuronook-emails` and run `functions/email-schema.sql` in its console.
2. **Bind D1 to Pages:** In the Pages project **Settings → Bindings** (Production), add a D1 binding named `EMAIL_DB` pointing to `neuronook-emails`.
3. **Configure Resend on a sending subdomain:**
   - Create a Resend account (free tier: 3,000 emails/month, 100/day).
   - Add a sending subdomain such as `mail.neuronook.app` (using a subdomain avoids any SPF conflict with Cloudflare Email Routing on the apex `neuronook.app`).
   - Add the DKIM and SPF DNS records Resend provides for `mail.neuronook.app`, and verify the domain in Resend.
   - Create an API key restricted to **Sending access** on `mail.neuronook.app`.
4. **Add Pages secrets and variables (Production only):**
   - `RESEND_API_KEY` (Secret): the sending-only Resend API key.
   - `EMAIL_TOKEN_SECRET` (Secret): a random 32+ character string from a password manager (shorter values fail closed with 503).
   - `EMAIL_FROM` (Variable, optional): defaults to `NeuroNook <updates@mail.neuronook.app>`.
   - `EMAIL_REPLY_TO` (Variable, optional): defaults to `support@neuronook.app`.
   - `SITE_ORIGIN` (Variable, optional): defaults to `https://neuronook.app`.
   - `MAX_SENDS_PER_IP_DAY` / `MAX_SENDS_GLOBAL_DAY` (Variables, optional): default to `5` and `80`.
   Leave Preview without these bindings and secrets so preview deployments cannot write to production or send real emails.
5. **Rate limiting:** In Cloudflare **Security rules → Rate limiting rules**, update your free-plan rate limit rule expression to cover both endpoints:
   `(http.request.uri.path eq "/count" or http.request.uri.path eq "/subscribe")`
   with a threshold of 20 requests per 10 seconds per IP.
6. **Verify after deploy:**
   - Open `https://neuronook.app/updates/` and submit your own email address.
   - Confirm the email arrives from `updates@mail.neuronook.app`, click the link, submit **Confirm my email**, and check `https://neuronook.app/stats` (behind Cloudflare Access).
   - Use **Send an email update → Test email (owner only)** on `/stats` to verify headers and formatting.
   - Click the unsubscribe link in the test email and confirm your status updates on `/stats`.

## Owner admin on `/stats`

All subscriber totals, CSV exports, broadcasts, and deletions stay behind the existing Cloudflare Access application on `https://neuronook.app/stats` (`isStatsOwner`):

- **Totals:** Confirmed Android waitlist, confirmed iOS updates, distinct people with a pending confirmation, and unsubscribed counts.
- **CSV export:** `/stats?export=android` and `/stats?export=ios` download CSV files of confirmed addresses. Cells starting with `=`, `+`, `-`, `@`, tab, or carriage return are prefixed with `'` to prevent spreadsheet formula injection; strip any leading `'` before importing into another mailer if an address starts with `+`.
- **Send an email update:** Defaults to `Test email (owner only)`. Sending to `android` or `ios` requires checking the confirmation box and sends personalized Resend batches of up to 100 emails with per-chunk `Idempotency-Key` headers, automatic retry on 429/5xx, and per-recipient RFC 8058 unsubscribe headers. Capped at 2,500 recipients per request (25 batches, safely inside Cloudflare Workers' 50-subrequest free limit); above 2,500, export the CSV and send via Resend Broadcasts.
- **Delete a subscriber:** Permanently removes one email row from `EMAIL_DB` for privacy erasure requests.

## Kill switch

| To stop | Do this |
| --- | --- |
| Sending emails immediately | Remove `RESEND_API_KEY` from Cloudflare Pages Production secrets and redeploy. `/subscribe` returns 503 and `/stats` disables sending while preserving stored subscribers. |
| All signups and lookups | Remove the `EMAIL_DB` binding in Pages Production settings and redeploy. |
| Erase all subscriber data | Delete the `neuronook-emails` D1 database after exporting any backup you want to keep. |
