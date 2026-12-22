#!/usr/bin/env bash
# Fetch pinned official code/model, verified before staging. Never include a test/user image.
set -euo pipefail
dest="${1:-Sync-App/vendor/face}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
npm pack @mediapipe/tasks-vision@0.10.21 --pack-destination "$tmp" --silent
archive="$tmp/mediapipe-tasks-vision-0.10.21.tgz"
echo "343736570f433c0100ffc360dbe70f09cc502a5fc573f5cd95954692edc9cfde  $archive" | sha256sum -c -
curl -fsSL --retry 3 --connect-timeout 15 --max-time 120 https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task -o "$tmp/face_landmarker.task"
echo "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  $tmp/face_landmarker.task" | sha256sum -c -
tar -xzf "$archive" -C "$tmp"
mkdir -p "$dest"
cp "$tmp/package/vision_bundle.mjs" "$tmp/face_landmarker.task" "$dest/"
cp -r "$tmp/package/wasm" "$dest/"
cp "$(dirname "$0")/LICENSE-MediaPipe.txt" "$dest/LICENSE.txt"
cat > "$dest/NOTICE.txt" <<'NOTICE'
MediaPipe Tasks Vision 0.10.21 (Google), Apache-2.0, https://github.com/google-ai-edge/mediapipe
Face Landmarker float16/1 model from Google MediaPipe model distribution:
https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker
NOTICE
