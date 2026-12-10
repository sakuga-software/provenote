#!/usr/bin/env bash
# Builds Provenote.app in apps/macos/build. Needs Xcode command line tools and pnpm.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
root="$(cd "$here/../.." && pwd)"
version="$(node -p "require('$root/packages/core/package.json').version")"

pnpm --dir "$root/packages/core" build
swift build --package-path "$here" -c release --arch arm64 --arch x86_64

app="$here/build/Provenote.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$(swift build --package-path "$here" -c release --arch arm64 --arch x86_64 --show-bin-path)/Provenote" "$app/Contents/MacOS/Provenote"
cp "$root/packages/core/dist/provenote-core.js" "$here/Provenote.icns" "$app/Contents/Resources/"
sed "s/__VERSION__/$version/g" "$here/Info.plist" > "$app/Contents/Info.plist"
codesign --force --sign - --entitlements "$here/Provenote.entitlements" "$app"
echo "$app"
