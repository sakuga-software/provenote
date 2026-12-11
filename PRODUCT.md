# Product

<!-- impeccable:product-schema 1 -->

Inferred from README.md and the redesign brief. No interview round took place (the work ran as an unattended agent). Each line is a fact from the repository unless marked *inferred*.

## Platform

web (apps/web). A native macOS app (apps/macos) shares the engine and the product language.

## Users

Photographers who publish real photos on Instagram and find the « Info IA » label on them. Often Lightroom Classic users who used the Remove tool in generative mode, sometimes only to clean dust. *Inferred:* they arrive frustrated, at a desk, with a folder of exports, and want an answer before they post again.

## Product Purpose

Explain, in plain French, why a platform labels a photo as AI: group the photos by cause, name the tool, the date and the field. Give the real fix at the source. Then write cleaned copies whose image data is identical to the byte, proved by a SHA-256 of the pixels.

## Positioning

Fully local: the browser CSP forbids every network call (`connect-src 'none'`). The engine never decodes the image; it rewrites metadata blocks only. It tells the truth: it removes the mention, not the retouch, and says so.

## Operating Context

Drop photos or a folder, read the causes, clean the batch in one step with one confirmation, download a zip or save to a folder (Chrome, Edge). The file map shows each part of the file and what the copy keeps.

## Capabilities and Constraints

- Formats: JPEG, PNG, WebP, HEIC/HEIF.
- Two modes: « Mention IA seulement » (default) and « Toutes les infos ».
- Optional removal of the EXIF `Software` field, off by default.
- No external fonts, CDNs or network calls. Fonts are self-hosted.
- French copy. Accessibility: keyboard, focus, contrast, reduced motion.

## Brand Commitments

- Name: provenote, lower case.
- Icon: design/icon.svg (a photo print with a red label peeled at the corner).
- Voice: plain, short, honest French sentences. No hype. Limits are stated.
- License: MIT, open source.
