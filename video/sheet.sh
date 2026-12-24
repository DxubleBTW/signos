#!/bin/sh
# Contact sheet: sh sheet.sh FROM TO EVERY [COLUMNS] [WIDTH] (in seconds). Writes out/sheet-N.png.
n=$(date +%H%M%S)-$1
f() { awk "BEGIN{printf \"%d\", $1*60}"; }
npx remotion render SignOS "out/seq-$n" --sequence --muted --image-format=jpeg --frames=$(f $1)-$(f $2) --every-nth-frame=$(f $3) --concurrency=6 --log=error 2>&1 | tail -15
ls out/seq-$n/*.jpeg | sed "s#out/##;s/^/file '/;s/$/'/" > out/list-$n.txt
ffmpeg -v error -y -f concat -i out/list-$n.txt -vf "scale=${5:-640}:-1,tile=${4:-4}x6:padding=6:margin=6:color=white" -fps_mode vfr "out/sheet-$n-%d.png"
ls out/sheet-$n-*
