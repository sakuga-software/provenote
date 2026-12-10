# Fixtures

- `base.jpg`: a 64×48 test image with no metadata, made with `sips`.
- `full.*`: `base` signed with `c2patool` (test certificate, action `c2pa.created`, `compositeWithTrainedAlgorithmicMedia`), then given IPTC DigitalSourceType, Lightroom Software, camera and copyright fields with `exiftool`. See `scripts/make-fixtures.sh`.
- `sd.png`: `base` with a Stable Diffusion `parameters` text chunk.
- `adobe-20220124-CA.jpg`: from [c2pa-org/public-testfiles](https://github.com/c2pa-org/public-testfiles), licensed CC BY-SA 4.0.
