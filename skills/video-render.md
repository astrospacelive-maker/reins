---
id: video-render
title: Code-made video: render pipeline
summary: Build films as deterministic code (canvas/WebGL), capture frames headlessly, encode and master with ffmpeg.
triggers: ffmpeg, webgl, three.js, motion graphics, code video, html video, remotion, video render, kadrlar
---
# Code-made video: render pipeline

## The contract: picture = function of time
Build one HTML page that exposes:
- `window.DURATION` — length in seconds.
- `window.drawFrame(t)` — draws the frame for time `t` (seconds). Pure: same `t`, same pixels.
- `window.READY` — `true` once fonts and images are loaded.
- optional `window.CUES` — list of `{t, sound, gain}` for the mixer.
- optional `window.TEXT_AT(t)` — visible text boxes, for the reading-time check.

Rules that make this work:
- No `Date.now()`, `performance.now()` or real timers inside drawing. Use `t` only.
- Randomness from a seeded generator (e.g. mulberry32 with a fixed seed), never `Math.random()`.
- No state carried between frames; any frame must render on its own. That allows parallel rendering and scrubbing.
- Draw on a fixed canvas size (1920×1080 or 1080×1920) and scale with CSS for preview only.
- Canvas 2D for flat design and type; WebGL/three.js only for real 3D or full-screen effects.

## Timeline first
Keep one `timeline.json`: sections, tempo (BPM), hit points, lines of voice with start times.
Picture, music cues, subtitles and sound effects all read it, so they cannot drift apart.

## Capture
- Headless Chromium (Playwright or Puppeteer). For each frame `f`: `drawFrame(f / fps)`, screenshot as JPEG quality 95, pipe to ffmpeg.
- Split the frame range across N browsers (N = CPU cores / 2) and join the parts with the concat demuxer.
- Encode: `ffmpeg -framerate 30 -f image2pipe -i - -c:v libx264 -crf 16 -preset slow -pix_fmt yuv420p part.mp4`
- Join: `ffmpeg -f concat -safe 0 -i parts.txt -c copy picture.mp4`

## Finish in ffmpeg, not in the page
- Film grain: `-vf noise=alls=6:allf=t` (cheap here, expensive in the browser).
- Mux audio: `ffmpeg -i picture.mp4 -i mix.wav -c:v copy -c:a aac -b:a 192k -shortest film.mp4`
- Web delivery: add `-movflags +faststart`.
- Vertical from horizontal: `-vf "crop=ih*9/16:ih,scale=1080:1920"`.
- Subtitles burned in: `-vf subtitles=subs.srt:force_style='FontName=Inter,FontSize=22'`.

## Quality checks (automate them)
- Contact sheet every second: `ffmpeg -i film.mp4 -vf "fps=1,scale=480:-1,tile=6x5" sheet.png` and look at it.
- Black or blank frames: `ffmpeg -i film.mp4 -vf blackdetect=d=0.1:pix_th=0.05 -f null -`
- Loudness: `ffmpeg -i film.mp4 -af ebur128 -f null -` (target in `video-sound`).
- Reading time: call `TEXT_AT(t)` across the timeline and flag any text shorter than the rule in `video`.
