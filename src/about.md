---
layout: page.njk
title: About NeuroNook & Wesley Keetch
description: NeuroNook is a private, playful mood journal and daily check-in app for iPhone and iPad built by independent software developer Wesley Keetch (weskcode).
keywords: Wesley Keetch, Wes Keetch, weskcode, NeuroNook developer, who made NeuroNook, NeuroNook Mood Journal, indie iOS developer
permalink: /about/
updated: 2026-12-24
ct: about
---

# About NeuroNook & Wesley Keetch

**NeuroNook** is a private wellness journal that keeps your entries on your device. It runs on iPhone and iPad, and it is made by **Wesley Keetch** (`@weskcode`).

## Why NeuroNook exists

Traditional mood trackers and journaling apps often fail right when you need them most—on tired, distracted, or overwhelmed days. Staring at a blank page can feel like homework, and many popular wellness apps ask for accounts, send telemetry, or punish you for missing a day.

NeuroNook replaces the blank page with nine short questions about sleep, stress, mood, motivation, social connection, and energy. You answer each one with a small construction game. Finishing a check-in builds a house on a seven-day neighborhood street, and your entries are stored on your device.

You can read [what a check-in looks like](/blog/what-is-neuronook-mood-journal-you-play/), see [why it suits people with ADHD](/adhd/), or check [what leaves your device](/privacy/).

## Facts for writers and reviewers

| Fact | Detail |
| --- | --- |
| App Store name | {{ app.storeName }} |
| What it is | A daily mood check-in journal. You answer nine short questions with small construction games. |
| Made by | Wesley Keetch, alone, in New York City |
| Devices | iPhone and iPad, iOS {{ app.minimumOS }} or iPadOS {{ app.minimumOS }} or later |
| Languages | {% for language in app.languages %}{{ "and " if loop.last }}{{ language.name }}{{ ", " if not loop.last }}{% endfor %} |
| Price | Free to download. Plus is {{ app.plus.monthly }} a month or {{ app.plus.yearly }} a year in the United States. |
| Free part | Daily check-ins with {{ app.miniGames.free }} mini-games, notes, Calendar, exports and reminders |
| Account and ads | None |
| Questions | [{{ site.email }}](mailto:{{ site.email }}) |

NeuroNook is for self-reflection. It is not a medical device, so please do not describe it as a treatment.

## About Wesley Keetch (`weskcode`)

**Wesley Keetch** (also known online as **Wes Keetch** or **`weskcode`**) is an independent iOS, macOS, and desktop software developer based in New York City. Alongside **NeuroNook**, his indie and open-source projects focus on calm, privacy-respecting tools and ADHD-friendly workflows—including **Nudge** (a full-screen hyperfocus break reminder app), **CheatSheet** (a native Swift developer notes app), **RHOIDS** (a privacy-first toilet health timer), **SunHat**, and **Words of Winter**.

### Find Wesley Keetch online

- **GitHub:** <a href="{{ site.author.profiles.github }}" rel="me noopener">github.com/weskcode</a>
- **X (Twitter):** <a href="{{ site.author.profiles.x }}" rel="me noopener">x.com/weskcode</a>
- **LinkedIn:** <a href="{{ site.author.profiles.linkedin }}" rel="me noopener">linkedin.com/in/wesley-keetch</a>
- **All projects & links:** <a href="{{ site.author.profiles.littlelink }}" rel="me noopener">weskcode.github.io/littlelink</a>
- **Email:** [{{ site.email }}](mailto:{{ site.email }})

## Note on similarly named apps

`neuronook.app` is the official home of **NeuroNook** (App Store ID `6745560129`) by Wesley Keetch. It is unrelated to *Neuro.Nook: Brain Games* or other brain-training apps on the App Store or Google Play.

<p><a class="store-link" href="{{ ct | storeLink }}"><img src="{{ '/assets/app-store-badge.svg' | asset }}" width="180" height="60" alt="Download NeuroNook on the App Store" loading="lazy" decoding="async"></a></p>
