# 0069 — Posters and videos are the owner's own choice

Status: accepted, 2026-12-16. The founder: "if my user is happy to use they can enable if they want, I don't force
them ... remove them from the public web now but don't remove from inside, just disable this option".

1. **One switch, off by default.** Settings → Features → "Posters & videos" (`growth` in
   `org_settings.enabled_features`) turns on the Growth page and Settings → Social. With it off, Growth shows one card
   with the switch; a manager is told to ask the owner.
2. **It is more than a hidden link.** The other switches (ADR 0024) only hide links. This one is also checked by the
   page and by every action that writes words with AI, makes a post or video, or saves the autopilot. Switching it
   off also switches the autopilot off and skips posts still waiting, so nothing goes out from a page nobody can see.
   Switching it on again does not switch the autopilot on.
3. **Nobody loses anything.** Migration `20261217000001` switches it on for restaurants that already connected a
   page, made a post or use the autopilot. No code, post or setting was deleted.
4. **Not advertised.** The home page, its plans, footer and manifest no longer mention AI posters or videos: the
   15:00 moment is gone, and the café's wall keeps a plain framed poster. The Partner plan's own films, reels and
   brand work are the founder's team's, and stay. Tests keep it so (`features.test.ts`).
5. **Never hidden from those who must know.** The terms of use say the feature exists and is off until switched on,
   and payment providers are always told about it (ADR 0068). Being optional does not lift their rules on AI images.

Replaces the "no switch hides it" choice of ADR 0058.
