#!/usr/bin/env bash
# Rebuilds the test fixtures. Needs: python3, sips (macOS), cwebp, c2patool, exiftool.
set -euo pipefail
out="${1:-packages/core/test/fixtures}"
work="$(mktemp -d)"
cd "$work"
python3 - <<'PY'
import struct, zlib
w, h = 64, 48
raw = b''.join(b'\x00' + b''.join(bytes((x*4 % 256, y*5 % 256, (x+y)*2 % 256)) for x in range(w)) for y in range(h))
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
open('base.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
PY
sips -s format jpeg base.png --out base.jpg >/dev/null
sips -s format heic base.png --out base.heic >/dev/null
cwebp -quiet base.png -o base.webp
cat > manifest.json <<'JSON'
{
  "claim_generator_info": [{"name": "provenote-fixture", "version": "0.1"}],
  "assertions": [{"label": "c2pa.actions", "data": {"actions": [{
    "action": "c2pa.created",
    "digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia",
    "softwareAgent": {"name": "Adobe Lightroom Classic", "version": "14.1"}
  }]}}]
}
JSON
for f in jpg png heic webp; do
  c2patool "base.$f" -m manifest.json -o "full.$f" -f >/dev/null
  exiftool -q -overwrite_original \
    -XMP-iptcExt:DigitalSourceType='http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia' \
    -XMP-xmp:CreatorTool='Adobe Lightroom Classic 14.1 (Macintosh)' \
    -EXIF:Software='Adobe Lightroom Classic 14.1 (Macintosh)' \
    -EXIF:Make=Fujifilm -EXIF:Model=X-T5 \
    -XMP-dc:Rights='(c) Jane Photo' -EXIF:Copyright='(c) Jane Photo' "full.$f"
done
exiftool -q -PNG:parameters='a cat, masterpiece Steps: 20, Sampler: Euler a, Model: sd_xl_base_1.0' -o sd.png base.png
cd - >/dev/null
cp "$work"/base.jpg "$work"/full.* "$work"/sd.png "$out"/
c2patool "$out/base.jpg" -m "$(dirname "$0")/lightroom-remove-manifest.json" -o "$out/lightroom-remove.jpg" -f >/dev/null
