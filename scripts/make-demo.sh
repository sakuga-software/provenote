#!/usr/bin/env bash
# Builds the demo photos of the README in the given folder (default: ./demo-photos).
# The photos come from Unsplash (Unsplash License) through picsum.photos. The C2PA manifests are demo data,
# signed with the c2patool test certificate. Needs curl, exiftool and c2patool.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:-demo-photos}"
mkdir -p "$out"

# picsum id, credit, manifest (none, lightroom-remove or photoshop-firefly)
photos=(
  "1027|Roksolana Zasiadko|lightroom-remove"
  "1011|Roberto Nickson|lightroom-remove"
  "64|Alexander Shustov|lightroom-remove"
  "836|Lechon Kirb|lightroom-remove"
  "65|Alexander Shustov|lightroom-remove"
  "399|Sunset Girl|photoshop-firefly"
  "823|Benjamin Combs|none"
  "91|Jennifer Trovato|none"
)

n=0
for entry in "${photos[@]}"; do
  IFS='|' read -r id credit manifest <<<"$entry"
  n=$((n + 1))
  file="$out/$(printf 'Seance-%02d.jpg' "$n")"
  curl -fsSL -o "$file" "https://picsum.photos/id/$id/2400/1600"
  exiftool -q -overwrite_original -Copyright="© $credit / Unsplash" -Artist="$credit" -Software="Adobe Lightroom Classic 15.6 (Macintosh)" "$file"
  if [[ "$manifest" != none ]]; then
    c2patool "$file" -m "$here/demo/$manifest.json" -o "$file" -f >/dev/null
  fi
done
echo "$out"
