---
title: "A Free Mood Tracker for Google Sheets"
seoTitle: "Free Mood Tracker for Google Sheets (With Template)"
description: Download a free mood tracker spreadsheet for Google Sheets, with six daily ratings and weekly averages. Build steps included. No email needed.
date: 2026-12-24
updated: 2026-12-24
keywords: mood tracker spreadsheet, google sheets mood tracker, mood tracker template, mood tracker google sheets free, mood log excel, NeuroNook
ct: note-google-sheets
related:
  - daily-check-in-questions-to-ask-yourself
  - start-a-mood-journal-when-you-hate-writing
  - private-mood-tracker-no-account
---

This free mood tracker is a spreadsheet you can open in Google Sheets or Excel. You rate six things from 1 to 5 each day, and it works out your averages for each week.

## Get the template

**<a href="{{ '/assets/mood-tracker-template.xlsx' | asset }}" download="mood-tracker-template.xlsx">Download the mood tracker template (.xlsx)</a>**

There is no email form. To open it in Google Sheets:

1. Go to Google Sheets on a computer and open a blank spreadsheet.
2. Choose **File**, then **Import**, then **Upload**, and pick the file.
3. Choose to replace the spreadsheet, and import.
4. On the **Log** tab, type your first day in cell A2. The other dates follow from it.

The file has two tabs. **Log** has 365 rows, one for each day. **Weeks** fills itself in.

## What you rate

| Column | Lowest | Highest |
| --- | --- | --- |
| Sleep | 1 = slept badly | 5 = slept well |
| Stress | 1 = very little | 5 = a lot |
| Mood | 1 = low | 5 = good |
| Motivation | 1 = none | 5 = plenty |
| Connection | 1 = on my own too much | 5 = close to people |
| Energy | 1 = empty | 5 = full |

There is also a column for a note, and you can leave it empty. Stress runs the other way from the rest, so a high number there is the hard end. The colors in the template allow for that.

## Build it yourself

If you would rather make your own, it takes about ten minutes.

1. In row 1, type these headings: Date, Sleep, Stress, Mood, Motivation, Connection, Energy, Note.
2. Type your first date in A2. In A3, type `=A2+1`, then drag it down for as many days as you want.
3. Select the rating cells. Choose **Data**, then **Data validation**, and allow whole numbers from 1 to 5.
4. Select the rating cells except Stress. Choose **Format**, then **Conditional formatting**, then **Color scale**. Set the minimum, midpoint and maximum to the numbers 1, 3 and 5, and pick a color for each.
5. Add a second color scale for the Stress cells, with the same numbers and the colors reversed.
6. Beside the log, add a weekly average for mood: `=IFERROR(AVERAGE(D2:D8),"")`. It stays empty for a week with no ratings.

Blank cells are left out of the average, so a missed day does not pull your week down.

## Add a chart

1. On the Log tab, select the Date and Mood columns with their headings. Hold Command on a Mac, or Ctrl on Windows, to pick the second one.
2. Choose **Insert**, then **Chart**.
3. Set the chart type to **Line chart**.

Add Sleep as a second line if you want to compare them. Two lines are easy to read. Six are not.

## Read your week

Once a week, open the Weeks tab and ask three questions:

- Which number moved the most since last week?
- What was different about the best day and the hardest day?
- Is there one small thing to try next week?

Two things that move together are a clue. They are not proof that one causes the other.

## Sheet, paper or app?

- **Use a sheet** if you like numbers, want your own columns, and often sit at a computer.
- **Use paper** if a screen is the last thing you want at night.
- **Use an app** if you mostly use your phone, want a reminder, or stop when things feel like data entry.

A spreadsheet in Google Drive is stored on Google's servers, and anyone you share it with can read it. Keep it private, or save the file on your own computer, if that matters to you.

I make an app called [NeuroNook](/), which asks nine questions across the same six areas. You answer with small construction games and it stores your journal on your device. It exports to CSV, so you can move to a spreadsheet later. It cannot import a spreadsheet.

## Short answers

**Can I use this on my phone?**
Yes, in the Google Sheets app. Small cells are fiddly, so rate one or two things there and fill in the rest later.

**Who can see my sheet?**
Only you, until you share it. Check the **Share** button to be sure.

**Do I need all six ratings?**
No. Keep the ones you will use and leave the other columns blank.

**Is this a clinical test?**
No. It is a personal record, and the averages are not a score of your health.
