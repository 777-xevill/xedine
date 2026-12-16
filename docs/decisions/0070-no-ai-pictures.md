# 0070: The AI picture step is off

Date: 2026-12-16 · Status: accepted (founder)

## Context
Polar refused payment access because the subscriptions included AI image and video generation. One step did
draw pictures: the "studio plate" (ADR 0040, 0057), made by FLUX.2 [klein] from the dish photo.

## Decision
Switch that step off for every restaurant: `STUDIO_PICTURES = false` in `src/modules/social/image-ai.ts`.
No picture is drawn, and a plate saved earlier is not used (there were none in the live database).

## What stays
Posters and short videos (templates and motion graphics from the real photo), the background cut-out, the AI
photo check, AI-written words, the text-to-speech line in videos, and the opt-in switch (ADR 0069). The code
of the picture step is kept.

## Consequence
The public terms line no longer says posters are "made by AI". Payment providers are told what AI still does.
Switching the step on again means telling them first.
