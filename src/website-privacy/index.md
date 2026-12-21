---
layout: page.njk
title: Website Privacy
seoTitle: "Website Privacy: What neuronook.app Counts | NeuroNook"
description: What neuronook.app counts, how our email lists work, how to opt out, and what we receive when you email support.
updated: 2026-12-20
ct: website-privacy
---

# Website privacy

This page is about the website, neuronook.app. The app has its own [privacy policy](/privacy/). The website never receives anything you write or answer in the app.

{% if not counter.on %}**The visit counter is switched off.** The text below describes what it does when it is on.

{% endif %}We count page views and download taps to learn which pages help people and which homepage works best. The counter is our own small script. It sends its counts to neuronook.app and to no other company's address.

## What we count

We keep daily totals, such as "40 views of the homepage" or "3 download taps from the FAQ". There are five kinds:

- which page was opened
- the website that linked to you, if your browser shares its name (we keep "google.com", never the full address or your search words)
- your country, which Cloudflare works out from your connection
- whether you use a phone, a tablet or a computer
- a tap on a link to our App Store page, once each time you open a page

Each one is a separate total, and nothing in the database links one to another. On a quiet day with a single visit, the totals for that day describe that one visit. They still hold no name, number or address for the visitor. If you reload a page, we count it again.

A tap opens the App Store. Apple does not tell us who you are. The counter records taps. It cannot see whether you install the app.

## What the counter and public pages do not do

- Set cookies, or save anything in your browser.
- Show ads, or load anything from another company.
- Store your name, email address, IP address or browser details in our counter.
- Recognize you when you come back, or follow you to other websites.
- Record how far you scroll, how you move, or what you type.
- Sell the totals, or share them with advertisers.

Your browser tells every website its name and version. We read that line to leave out robots and to tell a phone from a computer, then discard it.

## Homepage versions

We sometimes test versions of the animation at the top of the homepage. Everyone who opens the homepage in the same hour gets the same one. The choice depends only on the time. We add up views and download taps for each version. The rest of the page stays the same.

## How long we keep the totals

When the counter saves a new view or tap, it deletes totals older than two years. If the counter stops receiving events, older totals can stay in the database until counting resumes. Cloudflare can keep database recovery copies for up to 30 days.

## How to opt out

Turn on Global Privacy Control or Do Not Track in your browser, and our counter records nothing. Blocking JavaScript works too. Every page works the same with the counter blocked.

This switches off our counter only. Cloudflare still handles your visit, as described next.

## Who runs the servers

Cloudflare delivers this website and holds the totals for us. Like any web host, it receives your IP address, the address of the page you open, your browser's name and version, and sometimes the site that linked to you. It uses them to send you pages and to block attacks, under its own [privacy policy](https://www.cloudflare.com/privacypolicy/).

Cloudflare also keeps its own traffic statistics from its servers, such as requests by country and visitor numbers. We can see those totals in our Cloudflare account. They need no script or cookie, and the opt-out above does not change them.

<h2 id="email-lists">Email lists</h2>

If you sign up on the homepage or at [Updates](/updates/) for the Android waitlist or iOS &amp; app updates, we store only what you submit:

- your email address (normalized to lowercase)
- which list or lists you chose (Android waitlist, iOS updates, or both)
- whether you confirmed your address, and the timestamps of signup, confirmation, or unsubscribe

We use double opt-in. After you submit the form, we send one email with a confirmation link that expires in 48 hours. We do not add a list to active sends until you confirm that choice. If you are already confirmed on one list and sign up for the second, your confirmed list stays active while the new choice waits for confirmation.

Unconfirmed signups are deleted automatically after 7 days. If you unsubscribe, we keep your address as an unsubscribed suppression record so you are not added again by accident, unless you ask us to delete it completely or sign up and confirm again. To prevent spam without CAPTCHAs or cookies, we also keep a temporary daily counter keyed by a salted hash of your connection (never your raw IP address); those daily counters are deleted the next day.

Email list records live in their own Cloudflare D1 database, separate from the cookieless visit counter. We never link your email address to your journal entries or app check-ins. We send confirmation and update emails through [Resend](https://resend.com/legal/privacy-policy), which receives your email address and the message contents only to deliver the email.

Every update email includes a one-click unsubscribe link. To unsubscribe or ask us to delete your record completely, use that link or email [support@neuronook.app](mailto:support@neuronook.app).

## If you email us

If you email [Support](/support/) or send a privacy question, we receive your email address, your message, and any details or attachments you include. We use that information to answer your question or troubleshoot your request. Please leave out journal entries and other sensitive information.

## Questions

Email [support@neuronook.app](mailto:support@neuronook.app). If we change what we count, we will change this page first.
