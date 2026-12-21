# 0073: The home page is a landing page; the 3D café has its own page

Date: 2026-12-21 · Status: accepted (the founder's choice) · Changes: ADR 0064 step 4

## Context
Since ADR 0064 the home page (xedine.org `/`) was one day in a café in real-time 3D. The founder: "whenever I
open the website it loads for 4 seconds, which is not good for my branding". Measured on a slowed phone
(1.6 Mbps, 150 ms, CPU ×4): the 3D home finished loading in 8.6–9.2 s and fetched 2.2 MB. The founder wants
the home page to be a SaaS landing page "like nory.ai", with the 3D as another option, the same pricing,
and a motion graphics video he will send later.

## Decision
1. **`/` is a SaaS landing page** (`src/components/home/home-page.tsx`) laid out after nory.ai:
   a note above the bar → a sticky bar → a centred hero (two badges, a title with its last words in yellow,
   two buttons, a big frame) → panels with rounded tops that slide over the one before: a countries band
   (yellow), the AI crew (grey), "why owners switch" (white), true facts in big figures (yellow),
   "explore the platform" tabs (pale silver), what's new (white), then the same pricing and A–Z list as the
   3D day, and the same footer. Signed-in visitors still go straight to their restaurant.
2. **The 3D café day moves to `/3d`**, unchanged (`DayPage` + `SiteFooter`), linked from the bar and the
   hero's "See the café in 3D" (`prefetch={false}`, so the landing page never loads its code). It is public
   in `proxy.ts` and listed in the sitemap. The A–Z list's "See it" links go to `/3d#beat-…` from the home page.
3. **Fonts:** nory.ai uses Sharp Grotesk 20 and Graphik, both paid. We use their closest free cousins from
   Google Fonts, only inside `.home`: **Archivo** stretched to 118% and weight 800 for titles, **Hanken
   Grotesk** for reading; Bangla falls back to Noto Sans Bengali. The app keeps Inter (ADR 0063).
4. **Colours stay grey, silver and yellow** (non-negotiable 9); white and a pale silver only for the landing
   page's light panels (allowed since ADR 0056). Styles in `src/app/styles/home.css`, scoped to `.home`.
5. **No made-up proof.** nory.ai's rating badge, customer logos, results (97%, 100+ hours) and quotes have no
   Xedine equivalent yet (no pilot restaurant), so they are replaced by true facts: 10 countries, 2 languages,
   the free days, an offline till, and real shipped features. Add real ones when a restaurant agrees.
6. **The hero film** (the founder's `xedine-flow-16x9-r14-song`, 25 s, music and voice, 2026-12-21; it replaced
   the first cut, `xedine-one-of-one-16x9-r06-song`, the same day): encoded from E:\Editing (never edited there)
   into `public/home/` as 1080p (4.2 MB) and 720p (2 MB) H.264 with faststart, and a webp poster (the opening
   logo frame, 20 KB). The hero is sized by screen height too (`.home-hero*` in `home.css`; short screens drop
   the two badges), so about half the film or more shows before any scroll: 1280×720 49%, 1366×768 51%,
   1440×900 58%, 375×667 50%, 360×740 92%, 390×844 all of it. `HERO_VIDEO` in `home-page.tsx`;
   `HeroVideo` loads nothing with the page, then starts muted (browsers never start sound alone) with a small
   speaker button in its corner (the founder, 2026-12-21: no big button over the film): the first tap restarts
   it with sound, later taps mute and unmute. 720p on small screens or a link
   under 3 Mbps; Data Saver, 2G/3G or reduced motion wait on the poster with a play button. A new cut gets a
   new file name (r07…): `/home/*` is cached a year (`public/_headers`). `.mp4` is outside the sign-in guard
   (`proxy.ts` matcher), or the film was redirected to /sign-in. Cloudflare's static assets ignore byte ranges (always
   200, no Accept-Ranges) and iPhone Safari will not play such a video, so the film is served by
   `src/app/film/[file]/route.ts`: it reads the file through the `ASSETS` binding and answers 206 / 416
   (`src/lib/byte-range.ts`, tested).

## Result
Same slowed phone, three runs each (new page on a local production build, the 3D home on the live site):
the first paint and the main picture are about the same (new 1.8–2.2 s / 2.1–2.5 s, 3D 1.8–2.6 s /
2.2–3.2 s: the 3D home already showed a picture first). The gain is that there is no 3D to wait for: the
page is finished in ~2.8 s and 0.48 MB, where the 3D home kept loading until 8.6–9.2 s and 2.2 MB.
To do after the deploy: measure the live `/` again with time to first byte. If the HTML itself is slow, the
next fix is on the server (the sign-in check on `/`, the Workers free plan's CPU limit), not on the page.

## Words
New `home` namespace in `en.json` and `bn.json`; `landing3d.day.az.bodyElsewhere` for the A–Z list away from
the story. The page sends the client only `common` and `landing3d.day` (pricing and A–Z).
