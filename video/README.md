# The SignOS video

A [Remotion](https://www.remotion.dev) film. Nothing in it is filmed except one screen recording of the app. The bar is the app's own code, and the 3D computer is the website's. The script is [src/lines.ts](src/lines.ts). Change a line and its scene, caption and subtitle change with it.

```
npm install            also run it in .. and ../site, because the film uses their code
npm run sound          makes the music and the effects (needs uv and ffmpeg)
npx remotion studio    watch it and edit it
npm run film           writes out/SignOS.mp4 and out/SignOS.srt
```

**The voice.** Put one recording for each line in `public/voice`, named `01.m4a` to `11.m4a` (mp3, wav and ogg work too). Every scene then takes the time its recording needs, and the music gets quieter under the voice.

**The recording.** `public/recording.mp4` is SignOS reading a generated clip. It is not in the repository. Without it that scene shows a note.
