---
title: "What Is NeuroNook? A Mood Journal You Play on iPhone and iPad"
seoTitle: "What Is NeuroNook? The Mood Journal You Play"
description: NeuroNook is a private mood journal for iPhone and iPad. Answer nine short questions a day with small construction games, and build a street of houses.
date: 2026-11-15
updated: 2026-12-24
keywords: NeuroNook, NeuroNook app, NeuroNook Mood Journal, what is NeuroNook, mood journal iPhone, daily check-in app, private mood journal
ct: note-what-is
related:
  - gamified-mood-journal-what-helps
  - private-mood-tracker-no-account
  - mood-tracker-widget-iphone
---

NeuroNook is a daily check-in journal for iPhone and iPad. You answer nine questions with small construction games, and each finished check-in adds a house to your street.

I built it because many journals open on an empty page, and an empty page is hard to face at the end of a tired day. NeuroNook starts with a question and something to tap.

## What a daily check-in looks like

Each day has nine questions across six areas: sleep, stress, mood, motivation, social connection and energy. A question might read "How was your sleep quality last night?" You answer by tapping a brick to fill a gap in a wall.

Other questions use other games. You fit pipes together, hammer a nail or trace a blueprint. You can skip a question you would rather not answer.

After the ninth question you can add a short note. The note is optional. When you save, NeuroNook gives you a wellness score for the day and a house for your street.

## Your neighborhood

The Home screen shows your last seven days as a row of houses. Each house reflects that day's answers. The Calendar keeps the older days, one house per day, grouped by month on named streets.

You can look back at a day, read the note you left, and export your journal whenever you choose.

{% import "screenshot.njk" as screenshot %}
{% call screenshot.trigger("game-brick", "post-screenshot") %}
<img src="{{ '/assets/game-brick.webp' | asset }}" width="480" height="1044" alt="A NeuroNook check-in question about mood, answered with a brick in the wall" loading="lazy" decoding="async">
{% endcall %}
{{ screenshot.view("game-brick", "Lay the bricks", "A NeuroNook check-in question about mood, answered with a brick in the wall") }}

## What is free and what is Plus

The core app is free. It includes the daily check-in, optional notes, Calendar history, exports and reminders you set yourself. The free app has {{ app.miniGames.free }} mini-games, the Today's House widget, Lock Screen widgets and the reading guides in the Learning Center.

NeuroNook Plus is an optional subscription. In the United States it costs {{ app.plus.monthly }} a month or {{ app.plus.yearly }} a year. It adds {{ app.miniGames.plus }} more mini-games, Live Weather on your street, the Street Strip widget with your last seven days, Trends charts of your check-ins, a daily backup to your own private iCloud, every hat and face for your avatar, and up to three questions of your own. Everyone gets all of Plus free for the first {{ app.plus.freeDays }} days, with no sign-up and no payment. The app shows the price for your country and any free trial before you subscribe.

## Privacy

You do not need an account. Your journal is stored on your device, and NeuroNook has no ads. Two optional Plus features send something off the device. Live Weather sends a rounded location to Apple to fetch the weather. iCloud backup copies your journal to your own private iCloud. Apple and a service called RevenueCat handle Plus subscriptions. The app can contact RevenueCat when you open it, even if you never subscribe. RevenueCat never receives your journal. The [privacy policy](/privacy/) has the full list, and you can [test any journal app's privacy yourself](/blog/private-mood-tracker-no-account/).

## Apps with similar names

Another app has a similar name. NeuroNook, from Wesley Keetch, is the app described here. [Neuro.Nook](https://apps.apple.com/ca/app/neuro-nook/id6754170267) is a brain-training game app from Epic Genius LLC. The two are separate apps from separate developers.

## Who it is for

I made NeuroNook first for neurodiverse people, and for anyone who has tried a mood journal and quit. It works on iPhone and iPad. It needs iOS {{ app.minimumOS }} or later, and it is in English, Spanish, French, Japanese, Simplified Chinese, and Traditional Chinese.

NeuroNook is for personal reflection and general wellness. It is not a medical device, and it does not diagnose or treat anything.

You can find it on the [App Store]({{ ct | storeLink }}).
