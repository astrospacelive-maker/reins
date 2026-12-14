---
id: video-motion
title: Motion and typography for video
summary: Easing, timing on the beat, entrances and exits, type scale and subtitle layout.
triggers: motion graphics, easing, animatsiya, animation, kinetic type, subtitle, subtitr, titr, keyframe
---
# Motion and typography for video

## Easing vocabulary (pick at most two per film)
- **Precise**: fast start, long soft landing (cubic-bezier 0.16, 1, 0.3, 1). Interfaces, data, calm.
- **Overshoot**: lands slightly past and settles (0.34, 1.56, 0.64, 1). Playful, physical.
- **Linear**: only for continuous things (scrolling, rotation, a ticker) or for the one element that breaks the rules on purpose.
- **Stepped**: holds then jumps (12 fps "on twos"). Hand-made, paper, pixel looks. Keep the camera smooth even when drawings step.

## Timing
- Land on the beat: a move of length `d` that should arrive on beat time `b` starts at `b − d`.
- Use musical lengths: at 120 BPM a beat is 0.5 s, half a beat 0.25 s. Moves feel intentional when their lengths come from the tempo.
- Anticipation (small move back), action, follow-through (settle). Skip anticipation for UI; use it for characters and objects.
- Overlap: when several items enter, offset them by 40–80 ms; never all at once, never more than ~8 in a cascade.

## Entrances and exits
- Prefer reveals that belong to the medium: a mask wipe, a type line drawn, a card sliding from where it lives, an ink spread. Avoid default cross-fades.
- Every exit is designed too: things leave in the direction the story moves.
- No empty frames between shots unless the silence is the point.

## Type
- One family, two or three weights. Strong scale contrast: one huge element, small supporting text.
- Left-aligned blocks read faster than centred paragraphs.
- Minimum on-screen size: 1/20 of frame height for any word that must be read on a phone.
- Contrast at least 4.5:1 against what is behind it at every moment of the move.
- Subtitles are part of the layout: reserve their zone (bottom 15 %, inside safe area) and keep subjects out of it.

## Camera in a 2D world
- One function maps world to screen (`x, y, zoom`), and everything, including effects, uses it.
- Use at least four different moves in a film (push in, pan, tilt, track, cut to detail), and one signature shot.
- Keep the camera on every frame ("on ones") even when drawings step; a stepping camera looks like lag.
