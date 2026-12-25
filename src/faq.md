---
layout: page.njk
title: Frequently Asked Questions
seoTitle: "NeuroNook FAQ: ADHD, Privacy, Pricing and Devices"
description: Answers about NeuroNook for ADHD, on-device privacy, what is free and what Plus adds, supported devices and languages, and who makes the app.
keywords: NeuroNook FAQ, is NeuroNook good for ADHD, NeuroNook privacy, NeuroNook Plus, NeuroNook offline, Wesley Keetch NeuroNook
permalink: /faq/
updated: 2026-12-24
faq:
  - q: "What is NeuroNook?"
    a: "NeuroNook is a private wellness journal and daily mood check-in app for iPhone and iPad. Instead of facing a blank page, you answer nine short questions about sleep, stress, mood, motivation, social connection, and energy. You answer each one with a small construction game, and a finished check-in adds a house to a seven-day neighborhood."
  - q: "Is NeuroNook a good app for ADHD?"
    a: "NeuroNook was made with ADHD in mind, for people who get stuck on a blank page. Each check-in uses small tap-and-drag games, notes are optional, and you choose the reminders. There are no accounts, ads, or streak counters. NeuroNook follows the Reduce Motion setting, and you can skip a question. It is a self-reflection tool, not a medical device or treatment."
  - q: "Is NeuroNook related to other apps with similar names?"
    a: "No. NeuroNook (neuronook.app, App Store ID 6745560129) is a mood journal made by Wesley Keetch for iPhone and iPad. Neuro.Nook: Brain Games, by Epic Genius LLC, is a separate app from a separate developer."
  - q: "Does NeuroNook store my journal in the cloud or track me?"
    a: "Your check-ins, scores, and journal notes are stored on your device. NeuroNook has no user accounts, no ads, and no analytics SDKs of its own. Two optional Plus features use a service outside the device. iCloud Backup copies your journal to your own private iCloud, and Live Weather sends a rounded location to Apple WeatherKit. The app also checks Plus subscriptions with Apple and RevenueCat, which can happen when you open it. RevenueCat never receives your journal. The privacy policy lists what each service gets."
  - q: "Do I need an account to use NeuroNook?"
    a: "No. NeuroNook has no sign-up and no login. You open the app and start a check-in. Because there is no account, there is also no NeuroNook server that can restore your journal if you lose your device. Export a copy now and then, or turn on iCloud Backup if you have Plus."
  - q: "Does NeuroNook work offline?"
    a: "Check-ins, journal notes, the Calendar, and exports are built to work without a connection. To see for yourself, turn on airplane mode and do a check-in. Live Weather, iCloud Backup, and buying NeuroNook Plus need a connection."
  - q: "Is there a subscription?"
    a: "Yes, and it is optional. In the United States, NeuroNook Plus costs $4.99 a month or $34.99 a year. The app shows the price for your country before you subscribe. Everyone gets all of Plus free for the first 14 days, with no sign-up and no payment. After that, you can keep using the free check-in, notes, Calendar, and exports without a subscription."
  - q: "Is NeuroNook free? What does NeuroNook Plus include?"
    a: "NeuroNook is free to download. The free app includes daily check-ins with 7 mini-games, optional journal notes, Calendar history, reminders, Learning Center articles, the Today's House and Lock Screen widgets, and export as CSV, JSON, or PDF. NeuroNook Plus adds 28 more mini-games, Trends charts, Live Weather on your street, daily iCloud Backup, the full-week Street Strip widget, all avatar hats and faces, and up to three custom questions."
  - q: "Which devices and languages does NeuroNook support?"
    a: "NeuroNook runs on iPhone and iPad. An Android version is coming soon and is not available yet; you can join the Android waitlist at neuronook.app/updates/. The iPhone and iPad app needs iOS 26 or iPadOS 26 or later. The app is in English, Spanish, French, Japanese, Simplified Chinese, and Traditional Chinese."
  - q: "Who made NeuroNook?"
    a: "Wesley Keetch (weskcode), an independent developer in New York City, designed and built NeuroNook alone. Wesley also builds privacy-first and ADHD-friendly utilities such as Nudge and CheatSheet."
ct: faq
---

# Frequently Asked Questions

{% for item in faq %}
<section class="faq-item">
  <h2>{{ item.q }}</h2>
  <p>{{ item.a }}</p>
</section>
{% endfor %}

To check any app's privacy yourself, use the guide to [offline journal apps](/blog/private-mood-tracker-no-account/).

Still have a question? Visit [Support](/support/) or learn more [about NeuroNook and Wesley Keetch](/about/).

<p><a class="store-link" href="{{ ct | storeLink }}"><img src="{{ '/assets/app-store-badge.svg' | asset }}" width="180" height="60" alt="Download NeuroNook on the App Store" loading="lazy" decoding="async"></a></p>
