#!/bin/sh
# Makes out/SignOS.mp4 and out/SignOS.srt. Run in video/: sh film.sh
set -e
npx remotion render SignOS out/raw.mp4 --concurrency=12 --log=error
# Calm on purpose: a little under the -14 LUFS that YouTube plays at. Measured first, then set in one step, so the loudness does not pump.
got=$(ffmpeg -hide_banner -nostats -i out/raw.mp4 -af loudnorm=I=-18:TP=-1:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { echo "$got" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
ffmpeg -v error -y -i out/raw.mp4 -c:v copy -af "loudnorm=I=-18:TP=-1:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar 48000 -c:a aac -b:a 256k -movflags +faststart out/SignOS.mp4
npx tsx captions.ts out/raw.mp4 > out/SignOS.srt
ffprobe -v error -show_entries format=duration -of csv=p=0 out/SignOS.mp4
