---
layout: page.njk
title: ADHD Mood Tracker
seoTitle: ADHD Mood Tracker App for iPhone and iPad | NeuroNook
description: Quit every mood journal? NeuroNook asks nine short questions you answer with mini-games. No blank page, streak counter or account. Free to download.
keywords: ADHD mood tracker, mood journal for ADHD, ADHD mood journal, ADHD journal app, ADHD check-in app, neurodivergent wellness app, executive dysfunction journal, no blank page journal, NeuroNook
permalink: /adhd/
updated: 2026-12-24
ct: adhd
---

# An ADHD mood tracker you play instead of write

NeuroNook is a mood tracker for iPhone and iPad, made with ADHD in mind. It asks nine short questions a day, and you answer each one with a small construction game. There is no blank page, no streak counter and no account.

## Why mood journals get abandoned

- **Starting is the hard part.** An empty text box gives you nothing to react to. A brick to tap or a pipe to turn gives your hands a first move.
- **"How are you feeling?" is a big question.** NeuroNook splits it into sleep, stress, mood, motivation, social connection and energy, one question at a time.
- **The form never seems to end.** Here you know there are nine questions, and a finished house tells you that you are done.
- **One missed week feels like failure.** Many people stop there. A tracker that expects gaps is easier to come back to.

There is more on this in [how to journal with ADHD](/blog/why-blank-page-journals-fail-adhd/).

## What one check-in looks like

1. **Answer nine short questions.** You tap and drag. You can skip a question you would rather not answer.
2. **Add a note if you want one.** A few words, a paragraph or nothing at all.
3. **See your house.** It joins a street that holds your last seven days, and it follows your answers.
4. **Look back when you like.** The Calendar keeps your older days, and you can export everything to a file.

{% import "screenshot.njk" as screenshot %}
{% call screenshot.trigger("game-brick", "post-screenshot") %}
<img src="{{ '/assets/game-brick.webp' | asset }}" width="480" height="1044" alt="A NeuroNook check-in question about mood, answered with a brick in the wall" loading="lazy" decoding="async">
{% endcall %}
{{ screenshot.view("game-brick", "Lay the bricks", "A NeuroNook check-in question about mood, answered with a brick in the wall") }}

## What happens when you miss a day

That day has no house, and that is all. Nothing you built is taken away. The widgets count the days you checked in this month, so one gap does not reset the count.

Reminders are your choice. You set the time, or leave them off.

## Free and Plus

- **Free:** the daily check-in with {{ app.miniGames.free }} mini-games, notes, Calendar history, exports, reminders, the Learning Center with its *ADHD Support* guide, and the Today's House and Lock Screen widgets.
- **Plus, optional:** {{ app.plus.monthly }} a month or {{ app.plus.yearly }} a year in the United States. It adds {{ app.miniGames.plus }} more mini-games, Trends charts, daily iCloud Backup, Live Weather on your street, the full-week Street Strip widget, all avatar hats and faces, and up to three questions of your own.

Everyone gets all of Plus free for the first {{ app.plus.freeDays }} days, with no sign-up and no payment.

## Privacy

NeuroNook stores your check-ins, scores and notes on your device. It has no account, no ads and no analytics SDK of its own. With Plus, iCloud Backup can copy your journal to your own private iCloud if you turn it on. The [privacy policy](/privacy/) covers that, Live Weather and Plus purchases. You can also [test it yourself in airplane mode](/blog/private-mood-tracker-no-account/).

## Short answers

**Is NeuroNook a treatment for ADHD?**
No. It is a personal journal for self-reflection. It is not a medical device, and it does not diagnose, treat or replace care.

**Do I have to write anything?**
No. The note at the end is optional, and you can skip questions.

**Which devices does it run on?**
iPhone and iPad with iOS {{ app.minimumOS }} or iPadOS {{ app.minimumOS }} or later. The [FAQ](/faq/) has languages and more.

## Try NeuroNook on iPhone & iPad

<p><a class="store-link" href="{{ ct | storeLink }}"><img src="{{ '/assets/app-store-badge.svg' | asset }}" width="180" height="60" alt="Download NeuroNook on the App Store" loading="lazy" decoding="async"></a></p>

{% include "soon-badge.njk" %}

Explore more: [Best Apps for ADHD When You Keep Quitting Mood Journals](/blog/apps-for-adhd-mood-check-ins/) · [How to Journal With ADHD](/blog/why-blank-page-journals-fail-adhd/) · [25 Daily Check-In Questions](/blog/daily-check-in-questions-to-ask-yourself/) · [Start a Mood Journal Without Writing](/blog/start-a-mood-journal-when-you-hate-writing/) · [When You Can’t Name the Feeling](/blog/mood-tracking-when-you-cannot-name-the-feeling/) · [What Helps in a Gamified Journal](/blog/gamified-mood-journal-what-helps/) · [Self Care Apps Without Streaks](/blog/self-care-apps-without-streaks/) · [Get Back Into Journaling](/blog/get-back-into-journaling/) · [FAQ](/faq/)
