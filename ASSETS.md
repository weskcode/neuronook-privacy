# Asset sources

## Real app screenshots

The eight homepage screens are the [build 34 captures](#build-34-captures-december-10-2026). The sections before it record earlier sets.

### Captures, October 28, 2026

The three October screenshot sets are resized WebP copies of actual NeuroNook UI test attachments. No app controls, text, scores, or device frames were drawn or replaced. The example entries are synthetic fixtures; the detail screen, replaced on December 10, 2026, said “Mock entry for Oct 27, 2026.” Inspection found no personal journal content or identifying user information in these selected screens.

Source: `weskcode/NeuroNook`, historical source SHA `1614043f1d29e95d384e20c25b4b44c6ab0ca446`, U5 generation 8, `g8-en-light-default`. The test attachment manifest timestamps are **October 28, 2026 UTC**, as also documented in `reports/U5.md` section 19 of the October 26 program's evidence. These are recent historical captures, not a verification of the current app candidate. Device: iPhone 17e, iOS 27.0, English, light appearance, default text size; the neighborhood itself shows its nighttime sky.

| Website asset | Original attachment | SHA-256 of original PNG |
| --- | --- | --- |
| `neighborhood*.webp` | `9D6A544B-312F-415C-95C9-BEACD20F80E0.png` | `33581e74c6dc8a9e853fd347ebddb6bac8cd8fe5a8cd76e36009bd352e0a5afa` |
| `day-detail*.webp` (superseded December 10, 2026) | `915A5C9A-3EF2-492A-84AF-E484ADF21498.png` | `69c0d934f2f8eedbc01d5e392dfecbb2ba3fb9c87711fb056f551a15e0c6aac2` |
| `calendar*.webp` | `7F79206B-5D23-4A5B-B3AC-8ED10AE7C2F4.png` | `779d8343a46797399b5cf920f46b290799c4232b168f0beb4e2b35c9dab06ec8` |

The original 1170 × 2532 PNGs remain in the app's preserved evidence. The website copies were resized proportionally to 480 and 960 pixels wide with Pillow's Lanczos resampling, then encoded as WebP at quality 88. This is an offline asset preparation step, not part of the Eleventy build. `docs/screenshots.json` records provenance outside the published site assets. `social.png` uses a crop of the same real neighborhood screenshot with website copy.

### Daytime captures, November 7, 2026 (superseded December 10, 2026)

`neighborhood-day*.webp` and, until November 9, 2026, `calendar-current*.webp` are resized copies of screenshots taken from the running app on **November 7, 2026** at about 3 PM Eastern, so the neighborhood scene shows its daytime sky. Source: `weskcode/NeuroNook` at `799d41f4d4206e0fdadf59230193beb090f1264a` (`feature/cloud-batch-20261106-b2`, one commit past `develop`), a Debug simulator build. Device: iPhone 17e, iOS 27.2, English, light appearance, default text size, status bar fixed at 9:41. The app was launched with `--uitesting --uitesting-screenshots -themeMode light -selectedAvatar Face-VeryHappy -selectedAvatarOverlay Hat-HardHatYellow`. That seeds the in-memory mock journal and shows the hard-hat avatar on the profile button at the top left, and nothing was written to the app's stored settings. No app controls, text, scores, or device frames were drawn or replaced. The seeded entries are synthetic and the mock data fills every day of the month, including days after the capture date. The mock journal draws random scores on every launch, so the Home capture is from a launch whose Today entry scored 8 out of 10, which draws the complete house with an intact roof; the other houses in it are random.

| Website asset | Capture | SHA-256 of original PNG |
| --- | --- | --- |
| `neighborhood-day*.webp` | `home-day-perfect.png` | `9c60e8ca0a0d63f8624b0fa4f6a04517bd18e08aa52c07740fe3750e15a77926` |
| `calendar-current*.webp` | `calendar-day.png` | Superseded November 9, 2026 (see below). Earlier original: `6a547946907736db1d520f21a29e6e7aa65ff14e67343dc59223b2f374987fbc` |

The 1170 × 2532 originals are kept outside this repository, in `~/.codex/task-artifacts/neuronook-homepage-20261107/capture/`. `calendar-day.png` there is the original of the replaced Calendar capture. They were resized the same way as the October set. `neighborhood*.webp`, `calendar*.webp` and `social.png` are the October captures and no longer appear in the homepage markup (`social.png` is still the social preview image).

### Mini-game captures, November 7, 2026 (superseded November 9, 2026)

The five files below were replaced on November 9, 2026; this section records how the earlier set was made. The current set is documented in the next section.

`game-brick*.webp`, `game-pipes*.webp`, `game-foundation*.webp`, `game-plug*.webp` and `game-roof*.webp` feed the homepage mini-game carousel. They are resized copies of screenshots taken from the running app on **November 7, 2026**. Source: `weskcode/NeuroNook` at `799d41f4d4206e0fdadf59230193beb090f1264a` (`feature/cloud-batch-20261106-b2`), a Debug simulator build. Device: iPhone 18 Pro, iOS 27.2, English, light appearance, default text size, status bar fixed at 9:41. The app was launched with `--uitesting --uitesting-screenshots --uitesting-screenshots-skip-today -themeMode light`, which seeds the in-memory mock journal and starts today's check-in from an empty state. Each capture is the first screen a game shows, before any answer. They are questions 1, 2, 3, 4 and 7 of the canonical check-in plan. No app controls, text or device frames were drawn or replaced. The originals are 1206 × 2622 PNGs kept outside this repository, in `~/.codex/task-artifacts/neuronook-games-carousel-20261107/capture/`. They were resized to 480 and 960 pixels wide with Pillow's Lanczos resampling and encoded as WebP at quality 88.

| Website asset | Capture | SHA-256 of original PNG |
| --- | --- | --- |
| `game-brick*.webp` | `game-brick.png` | `65513273dfd804259d09993eb5f30493fd12dc67500a964c88d67550047da7bb` |
| `game-pipes*.webp` | `game-pipes.png` | `5d2ec13306ca56642218c91a4515c9e16d0ce8591a8ddce8ee60e6c3695e8b83` |
| `game-foundation*.webp` | `game-foundation.png` | `b2d0a6a2dc426a47d8cde027962ed4a6da63f33b3cfe18e69595f987fa95a136` |
| `game-plug*.webp` | `game-plug.png` | `44b505948dfa44824ff298751d95ea1fb0c516804b66bec8f1c1d45162faaba3` |
| `game-roof*.webp` | `game-roof.png` | `866e551e34b2f084c5c3f5cb3095f5e8715e2ddecaa1d9ffc8c172d8f8636c8f` |

### Refresh, November 9, 2026 (superseded December 10, 2026)

`calendar-current*.webp`, `game-brick*.webp`, `game-pipes*.webp`, `game-foundation*.webp`, `game-plug*.webp` and `game-roof*.webp` were replaced with new captures because the app's screens had changed since November 7: the Calendar has a Trends button in its top-right corner and a scrolling grass background, Plumbing now shows a pipe with a gap to fit, Foundation uses the real house art, and the Brick and Plug screens were restyled. Source: `weskcode/NeuroNook` at `a06418b35394ba9cafc6ffb9cffc06924d74b603` (`develop`). The Debug simulator build was the one the release-verification run produced from that revision, not a separate build for these captures. Both devices ran iOS 27.2, English, light appearance, default text size, status bar fixed at 9:41. The captures were driven through `agent-device`, not drawn or edited.

- Calendar: iPhone 17e, 1170 × 2532. Launched with `--uitesting --uitesting-screenshots -themeMode light -selectedAvatar Face-VeryHappy -selectedAvatarOverlay Hat-HardHatYellow`, then opened from Home. Nothing was written to the app's stored settings. The mock journal draws random scores on every launch and fills every day of the month, so the houses differ from the November 7 capture.
- Games: iPhone 18 Pro, 1206 × 2622. Launched with `--uitesting --uitesting-screenshots --uitesting-screenshots-skip-today -themeMode light`, which starts today's check-in from an empty state. Each capture is the first screen a game shows, before any answer: questions 1, 2, 3, 4 and 7 of the canonical check-in plan, reached with Skip.

| Website asset | Capture | SHA-256 of original PNG |
| --- | --- | --- |
| `calendar-current*.webp` | `calendar-day.png` | `6d3917b1f1678d7fe8785c7686941e5ebeb2c3f5c93052933ef09ba2867782f4` |
| `game-brick*.webp` | `game-brick.png` | `09a7a17d1fe170f4216d218a917416d11c258ff9c02be71956e33ada39850d54` |
| `game-pipes*.webp` | `game-pipes.png` | `6336b847d9829d7d9b8b8562afa0eacf52cdcd36c210bd01b6b2038910bbaa71` |
| `game-foundation*.webp` | `game-foundation.png` | `bb4653c92c714631d096844b6191b5b61871624d4f73b50d977fbf63d8e8354d` |
| `game-plug*.webp` | `game-plug.png` | `d1a74277dde34e665ecbac20731b54ad879531711bae5495535fd64e5180944a` |
| `game-roof*.webp` | `game-roof.png` | `de1d70bf5d924d8797de42e700f73a4167bcba806649bd526fd043da6be58dfb` |

The originals are kept outside this repository, in `~/.codex/task-artifacts/neuronook-site-screenshots-20261109/capture/`. They were resized to 480 and 960 pixels wide with Pillow's Lanczos resampling and encoded as WebP at quality 88, as before.

Not replaced: `neighborhood-day*.webp` (checked against a fresh Home launch; the street scene is unchanged), `day-detail*.webp` (an open pull request, #17, already replaces it), and `social.png` (a designed crop of the October night capture).

### Build 34 captures, December 10, 2026

All eight homepage screens were replaced: `neighborhood-day*`, `calendar-current*`, `day-detail*` and the five `game-*` sets. They are resized copies of screenshots taken from the running app on **December 10, 2026** Eastern time (December 11 UTC). They supersede the sets above for these assets.

- Source: `weskcode/NeuroNook` at `fff071f4574f5abd437800beb59a3976a4238486` (`develop`, version 1.1.0, build 34), a Debug simulator build.
- One local change to the sample data: the screenshot mock journal got fixed scores and short sample notes, and no entries after the capture date. The change is in `JournalEntryMockData.swift` only and was never committed. No screen, layout or artwork code changed.
- Device: iPhone 18 Pro, iOS 27.2, English, light appearance, default text size, status bar fixed at 9:41.
- Launch arguments: `--uitesting --uitesting-screenshots -hasCompletedOnboarding YES -themeMode light -selectedAvatar Face-VeryHappy -selectedAvatarOverlay Hat-HardHatYellow -sky.uitest.time 12:00`. The last argument sets the midday sky. `--uitesting` keeps the journal in memory.
- Home is one capture of the street after a sideways scroll.
- The game screens come from sample check-ins started with `--uitesting-screenshots-skip-today`. Each one shows an answer in place: questions 5, 2, 3, 4 and 7, in the order of the table.
- The Calendar and the day detail show a completed sample check-in. Its 8.2 score is the app's own result, and its note is sample text typed into the app.
- The screens were driven and captured through `agent-device`. No app controls, text, scores or device frames were drawn or replaced, and the entries are synthetic.

| Website asset | Capture | SHA-256 of original PNG |
| --- | --- | --- |
| `neighborhood-day*` | `home-day.png` | `b41ea5643838b8f58972728bc12f2deca4903046112d9611ede7aaccb292d0be` |
| `calendar-current*` | `calendar-day.png` | `d9334acc2e3ea6e5dd0a0ec5278c319371614f58d227b1411ae86172c0a4c98e` |
| `day-detail*` | `day-detail.png` | `3e5a657509d42cb08c64375d019191b24f9ac38414826b185efc5c8dc0fc6b59` |
| `game-brick*` | `game-brick.png` | `f0afddd9e23ff1582f7f081b9cbab95ba611fa328945575abb5868a0d8fadf49` |
| `game-pipes*` | `game-pipes.png` | `87b48e6fc6007dce945f230127be0f86edd0fb6dc2c058dd7907b3b9730c4804` |
| `game-foundation*` | `game-foundation.png` | `b4d2e6a07cbb46b1f0fea8a914e87e867aaf4338ff3d0138f0fb86985b7550b5` |
| `game-plug*` | `game-plug.png` | `417a6fd418d75b21e4efc34f9975ef43292b81129f2d43743e2fc3cdff117c6a` |
| `game-roof*` | `game-roof.png` | `20533eefd904b70d4463174394fd1698c0f6e885cdf5b9f0243224347b57ac74` |

The 1206 × 2622 originals are kept outside this repository, in `~/.codex/task-artifacts/neuronook-site-screenshots-20261210/capture/`. They were resized to 480 and 960 pixels wide with sharp's Lanczos resampling and encoded as WebP at quality 88. The AVIF files were then exported from the `*-large.webp` files with `sips -z <height> <width> -s format avif -s formatOptions 68` (45 for the Calendar):

- `neighborhood-day-640.avif`: 640 × 1392
- `calendar-current-560.avif` and `day-detail-560.avif`: 560 × 1218
- `game-*-320.avif`: 320 × 696
- `game-*-500.avif`: 500 × 1088

`social.png` was not replaced. It is still the designed crop of the October night capture.

`favicon.png` is a resized copy of NeuroNook's existing `Assets.xcassets/AppIcon.appiconset/appicon.png` at app source SHA `cb8f10abd7b33488d07da7bfbab413fab77ac974`. `apple-touch-icon.png` is the same icon resized to 180 × 180 with `sips -z 180 180`.

### Right-sized AVIF derivatives, December 7, 2026

Right-sized AVIF variants were generated from the existing `*-large.webp` screenshots and `apple-touch-icon.png` using macOS ImageIO (`public.avif`, quality 0.68 for screens, 0.72 for the header icon, sRGB, no EXIF/GPS/IPTC metadata):

- `logo-72.avif` (72 × 72, derived from `apple-touch-icon.png`) for the 36 × 36 header wordmark icon, with `favicon.png` as fallback.
- `neighborhood-day-640.avif` (640 × 1386 then, 640 × 1392 since December 10) shared between the hero center, preload link, and first feature story.
- `calendar-current-560.avif` and `day-detail-560.avif` (560 × 1212 then, 560 × 1218 since December 10) shared between hero side shots and feature stories so browsers download each screenshot once at every DPR.
- `game-*-320.avif` (320 × 696) and `game-*-500.avif` (500 × 1088) for the five mini-game carousel cards.

`calendar-current-560.avif` uses quality 45 to stay small. To regenerate it from `src/assets/`, run `sips -z 1218 560 -s format avif -s formatOptions 45 calendar-current-large.webp --out calendar-current-560.avif`.

Keep every AVIF width and height even. ImageIO splits larger AVIFs into tiles, and Chrome cannot decode a tiled AVIF with an odd height. The first `neighborhood-day-640.avif` (640 × 1385) and `game-*-500.avif` (500 × 1087) files were blank in Chrome for that reason. On December 9, 2026, they were exported again from the same `*-large.webp` files with `sips -z <height> <width> -s format avif -s formatOptions 68`.

The existing `*.webp` and `*-large.webp` files remain in `src/assets/` as WebP fallbacks and for structured-data `screenshot` URLs.

## Official App Store badge

`app-store-badge.svg` is Apple's unmodified English black “Download on the App Store” SVG, downloaded October 29, 2026 from:

https://toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/en-us?releaseDate=1710288000

It is served locally and links directly to https://apps.apple.com/us/app/neuronook/id6745560129. Its accessible name comes from the image alt text. The displayed badge preserves its aspect ratio and has surrounding clear space.

Usage: [Apple's marketing resources and identity guidelines](https://developer.apple.com/app-store/marketing/guidelines/). Apple owns its badge and trademarks; the site footer includes the attribution.

## Self-hosted Quicksand fonts and NeuroNook illustrations, December 10, 2026

The site loads WOFF2 versions of its self-hosted Quicksand fonts under the SIL Open Font License (`src/assets/fonts/OFL.txt`). To regenerate them, run `woff2_compress` on each source file in `src/assets/fonts/`.

- `quicksand-bold.woff2` uses `quicksand-bold.otf` for display headings. The source matches `NeuroNook/Font/Fonts/Quicksand_Bold.otf` in `weskcode/NeuroNook`.
- `quicksand-v3.woff2` uses the variable font `quicksand-v3.ttf` for body and UI copy.

Interior pages preload the body font. The homepage skips that preload to keep bandwidth available for the hero image. The body font uses `font-display: swap`. Until it arrives, text shows in `Quicksand Fallback`, which is local Arial resized to Quicksand's width so that the swap keeps the line breaks. The `size-adjust`, `ascent-override` and `descent-override` values in `src/assets/site.css` were measured in Chrome on December 11, 2026, from the site's own copy at weights 500 and 700. Measure them again if the font file changes.

Mascot and house illustrations in `src/assets/` (`mascot-happy`, `mascot-proud`, `mascot-calm`, `mascot-curious` at 216 × 220; `house-a` through `house-e` at 320 × 320) were composited and resized from `weskcode/NeuroNook` (`NeuroNook/Assets.xcassets/`) using macOS CoreGraphics and ImageIO (`public.avif` with transparent PNG fallbacks, sRGB, even dimensions).

## Homepage animation art, December 10, 2026

Everything in `src/assets/scene/` is NeuroNook's own game art, resized to WebP with `sharp` from `NeuroNook/Assets.xcassets/` in `weskcode/NeuroNook`. No picture was drawn or generated for the website.

| File | App asset |
| --- | --- |
| `house-<letter>-great`, `-steady`, `-tough` | `House<LETTER>-complete`, `-damaged`, `-WORST`, at 440 × 440 |
| `house-*-lit` | Made from the matching house: its window pixels, filled with one warm color |
| `lot` | `emptyLot` |
| `mascot`, `face-*` | `CharacterBlankFace`, `Face-Curious`, `Face-Hopeful`, `Face-Happy`, `Face-VeryHappy` |
| `brick`, `pipe`, `nail`, `hammer` | The pieces from the Brick, Plumbing and Hammer games |
| `sun`, `moon`, `road` | `Sun`, `Moon` and a strip of `LightModeRoad` |

The animation is an illustration. It is faster than the app and leaves out the app's screens. The house for each day follows the app's own rule: a higher check-in score draws a more complete house.

### Watermarks and hero frames, December 11, 2026

The eight website screenshots carry a small NeuroNook wordmark. The WebP and AVIF thumbnails and the 960 px WebP previews contain the mark in the image pixels. The original app captures are the unmarked source.

The Calendar uses a Sage iPhone 17 frame. The neighborhood uses a Black iPhone 18 Pro frame. Day detail uses a Cloud White iPhone Air frame. The 480 and 720 px WebP composites use [Screeny’s iPhone frames](https://getscreeny.app/frames) and the same watermarked captures. The enlarged views show the unframed 960 px images. Screeny lists the bezels as free for mockups, store listings, posts, and client work. We checked the terms on December 11, 2026. The website ships the composed screenshots. [Screeny’s usage terms](https://getscreeny.app/frames#using-these)
