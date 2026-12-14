---
id: video
title: Making video
summary: Planning, generating, and editing video with AI tools and ffmpeg.
triggers: video, videos, клип, видео, rolik, montaj, edit, kadr, scene, sahna, reel, shorts, tiktok, youtube, animation, animatsiya, ffmpeg, subtitle, subtitr, higgsfield, runway, kling, sora, veo
---
# Making video

## Brief first (ask once if missing)
- Purpose and platform (YouTube 16:9, Reels/Shorts/TikTok 9:16, square 1:1).
- Length, style (photoreal, anime, motion graphics), language of voice and subtitles.
- Assets the user already has (footage, logo, music, voice).

## Plan
- Write a shot list: shot number, duration, what is seen, camera move, audio.
- Keep shots 2 to 6 seconds for social; one idea per shot.
- Lock the look with one reference image before generating many shots (consistency).

## Generate
- One prompt per shot: subject, action, setting, lighting, camera, lens, mood. No contradictions.
- Generate one test shot, check it, then batch. Do not burn credits on blind batches.
- Keep the same character description word for word across shots.

## Edit (ffmpeg recipes)
- Concatenate: `ffmpeg -f concat -safe 0 -i list.txt -c copy out.mp4`
- Vertical crop: `-vf "crop=ih*9/16:ih,scale=1080:1920"`
- Burn subtitles: `-vf subtitles=subs.srt`
- Normalize audio: `-af loudnorm=I=-14:TP=-1.5:LRA=11`
- Web-friendly: `-c:v libx264 -crf 20 -preset slow -pix_fmt yuv420p -movflags +faststart`

## Deliver
- File path, resolution, duration, and which shots were regenerated and why.
