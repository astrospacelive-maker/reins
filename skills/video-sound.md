---
id: video-sound
title: Sound for video
summary: Voice, music and effects in three layers; ducking, loudness targets, licensing of audio assets.
triggers: voiceover, ovoz berish, narration, sfx, foley, loudness, lufs, musiqa, sound design, audio mix
---
# Sound for video

## Three layers
1. **Room**: a quiet bed (air, hum, distant city) so silence is never digital zero.
2. **Effects**: every visible action gets a sound that matches its material (paper rustle, glass tick, soft UI click, whoosh only for real speed).
3. **Music**: instruments that fit the look; avoid generic piano-and-strings unless the style asks for it.

## Voice
- Write for the ear: short sentences, one idea each, numbers rounded.
- Record or synthesize line by line; check every line by transcribing it back and comparing with the script.
- Leave 150–300 ms of air before and after lines; edit breaths, do not delete them all.
- J-cut and L-cut: let sound start before the picture changes, or continue after it.

## Mix numbers
- Music under voice: about 8–10 dB lower while someone speaks (sidechain or volume automation).
- High-pass voice at ~80 Hz; cut low end from music under speech to avoid mud.
- Platform loudness: about −14 LUFS integrated, true peak below −1 dBTP for YouTube/Instagram/TikTok.
- `ffmpeg -i mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=summary -f null -` to measure, then apply with measured values (two-pass).

## Making effects without samples
Noise + filter + envelope covers most UI and motion sounds:
- click: 5 ms noise burst, high-pass 2 kHz, fast decay;
- whoosh: 300–600 ms noise, band-pass sweeping up, fade in and out;
- thump: 60–90 Hz sine with a 120 ms decay.
WebAudio `OfflineAudioContext` can render these to WAV in Node or the browser.

## Licensing
Use only assets you may use: your own recordings, CC0, CC BY (credit it), or licensed libraries.
Keep a `CREDITS.txt` with title, author, licence and link for every sound and font.
