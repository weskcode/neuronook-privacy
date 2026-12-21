---
layout: page.njk
title: Frequently Asked Questions
seoTitle: "NeuroNook FAQ: ADHD, Privacy, Pricing and Devices"
description: Answers about NeuroNook for ADHD, on-device privacy, what is free and what Plus adds, supported devices and languages, and who makes the app.
keywords: NeuroNook FAQ, is NeuroNook good for ADHD, NeuroNook privacy, NeuroNook Plus, NeuroNook offline, Wesley Keetch NeuroNook
permalink: /faq/
updated: 2026-12-10
faq:
  - q: "What is NeuroNook?"
    a: "NeuroNook is a private wellness journal and daily mood check-in app for iPhone and iPad. Instead of facing a blank page, you answer nine short questions about sleep, stress, mood, motivation, social connection, and energy. You answer each one with a small construction game, and a finished check-in adds a house to a seven-day neighborhood."
  - q: "Is NeuroNook a good app for ADHD?"
    a: "NeuroNook was made with ADHD in mind, for people who get stuck on a blank page. Each check-in uses small tap-and-drag games, notes are optional, and you choose the reminders. There are no accounts, ads, or streak counters. Version 1.1 also follows the Reduce Motion setting. It is a self-reflection tool, not a medical device or treatment."
  - q: "Is NeuroNook related to other apps with similar names?"
    a: "No. NeuroNook (neuronook.app, App Store ID 6745560129) is a mood journal made by Wesley Keetch for iPhone and iPad. Neuro.Nook: Brain Games, by Epic Genius LLC, is a separate app from a separate developer."
  - q: "Does NeuroNook store my journal in the cloud or track me?"
    a: "Your check-ins, scores, and journal notes are stored on your device. NeuroNook has no user accounts, no ads, and no analytics SDKs of its own. Version 1.1 adds three optional features that use a service outside the device. iCloud Backup copies your journal to your own private iCloud, Live Weather sends a rounded location to Apple WeatherKit, and Plus subscriptions are checked with StoreKit and RevenueCat."
  - q: "Do I need an account to use NeuroNook?"
    a: "No. NeuroNook has no sign-up and no login. You open the app and start a check-in. Because there is no account, there is also no NeuroNook server that can restore your journal if you lose your device. Export a copy now and then if you want one."
  - q: "Does NeuroNook work offline?"
    a: "Check-ins, journal notes, the Calendar, and exports are built to work without a connection. To see for yourself, turn on airplane mode and do a check-in. In version 1.1, Live Weather, iCloud Backup, and buying NeuroNook Plus need a connection."
  - q: "Is there a subscription?"
    a: "The version on the App Store today has no subscription. Version 1.1 adds NeuroNook Plus, an optional subscription that is billed monthly or yearly. You can keep using the free check-in, notes, Calendar, and exports without it."
  - q: "Is NeuroNook free? What does NeuroNook Plus include?"
    a: "NeuroNook is free to download. The free app includes daily check-ins, optional journal notes, Calendar history, exports, and reminders. Version 1.1 adds free Learning Center articles, the Today's House and Lock Screen widgets, and export as CSV, JSON, or PDF. Optional NeuroNook Plus, also coming in version 1.1, adds more mini-games, Trends charts, Live Weather on your street, daily iCloud Backup, the full-week Street Strip widget, all avatar hats and faces, and up to three custom questions."
  - q: "Which devices and languages does NeuroNook support?"
    a: "NeuroNook runs on iPhone and iPad. An Android version is coming soon and is not available yet; you can join the Android waitlist at neuronook.app/updates/. The version on the App Store today needs iOS 18.2 or iPadOS 18.2 or later. Version 1.1 will need iOS 26 or iPadOS 26 or later. The app is in English today, with Spanish, Japanese and Chinese coming in version 1.1."
  - q: "Who created NeuroNook?"
    a: "NeuroNook was created by independent iOS developer Wesley Keetch (weskcode), who also builds privacy-first and ADHD-friendly utilities such as Nudge and CheatSheet."
ct: faq
---

# Frequently Asked Questions

{% for item in faq %}
<section class="faq-item">
  <h2>{{ item.q }}</h2>
  <p>{{ item.a }}</p>
</section>
{% endfor %}

Still have a question? Visit [Support](/support/) or learn more [about NeuroNook and Wesley Keetch](/about/).

<p><a class="store-link" href="{{ ct | storeLink }}"><img src="{{ '/assets/app-store-badge.svg' | asset }}" width="180" height="60" alt="Download NeuroNook on the App Store" loading="lazy" decoding="async"></a></p>
