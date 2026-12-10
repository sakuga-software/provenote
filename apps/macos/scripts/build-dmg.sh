#!/usr/bin/env bash
# Builds Provenote-<version>.dmg in apps/macos/build, with the app and a link to Applications.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
root="$(cd "$here/../.." && pwd)"
version="$(node -p "require('$root/packages/core/package.json').version")"
app="$("$here/scripts/build-app.sh" | tail -1)"

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
cp -R "$app" "$stage/"
ln -s /Applications "$stage/Applications"
cat > "$stage/Lisez-moi.txt" <<TXT
provenote $version

1. Glissez Provenote dans le dossier Applications.
2. Ouvrez-le une fois. macOS refuse : l'app n'est pas encore signée par un compte développeur Apple.
3. Ouvrez Réglages Système > Confidentialité et sécurité, descendez et cliquez « Ouvrir quand même ».

Code source : https://github.com/sakuga-software/provenote
TXT

dmg="$here/build/Provenote-$version.dmg"
rm -f "$dmg"
hdiutil create -volname "provenote $version" -srcfolder "$stage" -fs HFS+ -format UDZO -ov "$dmg" >/dev/null
echo "$dmg"
