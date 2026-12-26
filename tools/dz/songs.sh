#!/bin/bash
# The three pieces of music Tawhid gave for Dead Zone (3.7): cut, made equally loud (-16 LUFS) and small. songs.sh <folder with lobby_music.mp3 game_start_music.mp3 match_win_music.mp3>
# Where a song goes round again (src/dz/ears.ts, SONGS) was found by comparing the beat at the end with the beat at the beginning.
set -e; O=$(dirname "$0")/../../dzpack/songs; mkdir -p "$O"
one() { L=$(ffmpeg -hide_banner -ss "$3" -to "$4" -i "$1" -af ebur128 -f null - 2>&1 | grep -A3 "Integrated loudness" | grep "I:" | tail -1 | awk '{print $2}'); G=$(awk "BEGIN{print -16-($L)}"); ffmpeg -v error -y -ss "$3" -to "$4" -i "$1" -af "volume=${G}dB,afade=t=in:d=0.012,afade=t=out:st=$(awk "BEGIN{print $4-$3-0.4}"):d=0.4" -c:a libmp3lame -b:a "$5" -joint_stereo 1 -ar 44100 -map_metadata -1 -id3v2_version 0 "$O/$2.mp3"; echo "$2 was $L LUFS, $G dB"; }
one "$1/lobby_music.mp3" lobby 0.9 105.9 96k
one "$1/game_start_music.mp3" start 0 153 96k
one "$1/match_win_music.mp3" win 18.22 131.6 96k
