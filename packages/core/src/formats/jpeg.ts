import { creditsFromIim, creditsFromXmp } from "../credits";
import { analyzeC2pa } from "../c2pa";
import { ParseError, be16, concat, indexOf, latin1, startsWith, u16be, u32be, utf8 } from "../bytes";
import { analyzeExif, blankExifRanges, orientationOnlyTiff, parseExif, targetedExifRanges } from "../exif";
import { Sha256 } from "../hash";
import { AI_GENERATOR_TEXT_PATTERN } from "../sources";
import type { Block, CleanMode, Finding } from "../types";
import { analyzeXmp, cleanXmpTargeted, containsXmpTargets } from "../xmp";
import type { CleanOptions, FormatHandler } from "./handler";

const XMP_ID = "http://ns.adobe.com/xap/1.0/\0";
const XMP_EXT_ID = "http://ns.adobe.com/xmp/extension/\0";
const EXIF_ID = "Exif\0\0";

type SegmentKind =
  | "jfif"
  | "exif"
  | "xmp"
  | "xmp-ext"
  | "icc"
  | "mpf"
  | "jumbf"
  | "photoshop"
  | "adobe"
  | "comment"
  | "other-app"
  | "image";

interface Segment {
  marker: number;
  start: number;
  end: number;
  payloadStart: number;
  kind: SegmentKind;
}

interface ParsedJpeg {
  segments: Segment[];
  /** Offset of the first SOS marker. Everything from here is copied unchanged. */
  scanStart: number;
}

function classify(bytes: Uint8Array, marker: number, p: number): SegmentKind {
  if (marker === 0xfe) return "comment";
  if (marker < 0xe0 || marker > 0xef) return "image";
  if (marker === 0xe0) return "jfif";
  if (marker === 0xe1 && startsWith(bytes, EXIF_ID, p)) return "exif";
  if (marker === 0xe1 && startsWith(bytes, XMP_ID, p)) return "xmp";
  if (marker === 0xe1 && startsWith(bytes, XMP_EXT_ID, p)) return "xmp-ext";
  if (marker === 0xe2 && startsWith(bytes, "ICC_PROFILE\0", p)) return "icc";
  if (marker === 0xe2 && startsWith(bytes, "MPF\0", p)) return "mpf";
  if (marker === 0xeb && startsWith(bytes, "JP", p)) return "jumbf";
  if (marker === 0xed) return "photoshop";
  if (marker === 0xee && startsWith(bytes, "Adobe", p)) return "adobe";
  return "other-app";
}

function parse(bytes: Uint8Array): ParsedJpeg {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new ParseError("Not a JPEG file");
  const segments: Segment[] = [];
  let o = 2;
  while (o < bytes.length) {
    if (bytes[o] !== 0xff) throw new ParseError(`Bad JPEG marker at ${o}`);
    while (bytes[o + 1] === 0xff) o++;
    const marker = bytes[o + 1]!;
    if (marker === 0xda || marker === 0xd9) return { segments, scanStart: o };
    if (marker >= 0xd0 && marker <= 0xd7) {
      o += 2;
      continue;
    }
    const length = u16be(bytes, o + 2);
    const end = o + 2 + length;
    if (end > bytes.length) throw new ParseError("Truncated JPEG segment");
    segments.push({ marker, start: o, end, payloadStart: o + 4, kind: classify(bytes, marker, o + 4) });
    o = end;
  }
  throw new ParseError("JPEG has no image data");
}

function payload(bytes: Uint8Array, s: Segment): Uint8Array {
  return bytes.subarray(s.payloadStart, s.end);
}

function appName(s: Segment): string {
  return s.marker === 0xfe ? "COM" : `APP${s.marker - 0xe0}`;
}

function jumbfStores(bytes: Uint8Array, segments: Segment[]): Map<number, Uint8Array> {
  const parts = new Map<number, Uint8Array[]>();
  for (const s of segments.filter((x) => x.kind === "jumbf")) {
    const p = payload(bytes, s);
    const instance = u16be(p, 2);
    const sequence = u32be(p, 4);
    const list = parts.get(instance) ?? [];
    list.push(sequence === 1 ? p.subarray(8) : p.subarray(16));
    parts.set(instance, list);
  }
  return new Map([...parts].map(([k, v]) => [k, concat(v)]));
}

function extendedXmp(bytes: Uint8Array, segments: Segment[]): string {
  const chunks = segments
    .filter((s) => s.kind === "xmp-ext")
    .map((s) => payload(bytes, s).subarray(XMP_EXT_ID.length))
    .map((p) => ({ offset: u32be(p, 36), data: p.subarray(40) }))
    .sort((a, b) => a.offset - b.offset);
  return utf8(concat(chunks.map((c) => c.data)));
}

function digest(bytes: Uint8Array, parsed: ParsedJpeg): string {
  const hash = new Sha256();
  for (const s of parsed.segments) if (s.kind === "image") hash.update(bytes.subarray(s.start, s.end));
  hash.update(bytes.subarray(parsed.scanStart));
  return hash.hex();
}

function trailingWarnings(bytes: Uint8Array, scanStart: number): string[] {
  const eoi = lastEoi(bytes);
  const tail = bytes.subarray(scanStart);
  const warnings: string[] = [];
  if (eoi >= 0 && eoi + 2 < bytes.length - 16) {
    const after = bytes.subarray(eoi + 2);
    if (indexOf(after, "c2pa") >= 0 || indexOf(after, "http://ns.adobe.com/xap/1.0/") >= 0) {
      warnings.push(
        "Des données après la fin de l'image (image secondaire, carte de gain HDR) contiennent aussi des métadonnées. provenote ne les modifie pas.",
      );
    }
  }
  if (indexOf(tail, "jumb") >= 0 && indexOf(tail, "c2pa") >= 0 && warnings.length === 0) {
    warnings.push("Un manifeste C2PA semble présent dans les données image. provenote ne le modifie pas.");
  }
  return warnings;
}

function lastEoi(bytes: Uint8Array): number {
  for (let i = bytes.length - 2; i >= 0; i--) if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return i;
  return -1;
}

function audit(bytes: Uint8Array) {
  const parsed = parse(bytes);
  const { segments } = parsed;
  const findings: Finding[] = [];

  for (const [instance, store] of jumbfStores(bytes, segments)) {
    if (indexOf(store, "c2pa") >= 0) findings.push(analyzeC2pa(store, "APP11 (JUMBF)"));
    else
      findings.push({
        kind: "other-metadata",
        severity: "info",
        generative: false,
        location: `APP11 (JUMBF ${instance})`,
        title: "Boîte JUMBF",
        detail: `${store.length} octets`,
        removedBy: ["all"],
      });
  }
  for (const s of segments) {
    const p = payload(bytes, s);
    switch (s.kind) {
      case "exif":
        findings.push(...analyzeExif(p.subarray(EXIF_ID.length), "APP1 (EXIF)"));
        break;
      case "xmp": {
        const xml = utf8(p.subarray(XMP_ID.length));
        findings.push(...analyzeXmp(xml, "APP1 (XMP)"));
        findings.push(xmpSummary(xml, "APP1 (XMP)"));
        break;
      }
      case "photoshop":
        findings.push({
          kind: "iptc-iim",
          severity: "info",
          generative: false,
          location: "APP13 (Photoshop IRB)",
          title: "Ressources Photoshop / IPTC-IIM",
          detail: `${p.length} octets`,
          removedBy: ["all"],
          credits: creditsFromIim(p),
        });
        break;
      case "comment": {
        const text = latin1(p);
        const ai = AI_GENERATOR_TEXT_PATTERN.test(text);
        findings.push({
          kind: ai ? "ai-generator-text" : "comment",
          severity: ai ? "provenance" : "info",
          generative: ai,
          location: "COM",
          title: "Commentaire JPEG",
          detail: text.slice(0, 200),
          removedBy: ai ? ["targeted", "all"] : ["all"],
        });
        break;
      }
      case "other-app":
        findings.push({
          kind: "other-metadata",
          severity: "info",
          generative: false,
          location: appName(s),
          title: "Autre bloc de métadonnées",
          detail: latin1(p, 0, Math.min(p.length, 24)).replace(/[^\x20-\x7e]/g, "."),
          removedBy: ["all"],
        });
        break;
    }
  }
  const ext = extendedXmp(bytes, segments);
  if (ext) findings.push(...analyzeXmp(ext, "APP1 (XMP étendu)"));
  return { findings, imageDigest: digest(bytes, parsed), warnings: trailingWarnings(bytes, parsed.scanStart), layout: layout(bytes, parsed) };
}

const BLOCK_LABELS: Record<SegmentKind, [string, string | undefined]> = {
  jfif: ["JFIF", undefined],
  exif: ["EXIF", "APP1 (EXIF)"],
  xmp: ["XMP", "APP1 (XMP)"],
  "xmp-ext": ["XMP étendu", "APP1 (XMP étendu)"],
  icc: ["ICC", undefined],
  mpf: ["MPF", undefined],
  jumbf: ["C2PA", "APP11"],
  photoshop: ["IPTC", "APP13"],
  adobe: ["Adobe", undefined],
  comment: ["COM", "COM"],
  "other-app": ["APP", undefined],
  image: ["Tables", undefined],
};

function layout(bytes: Uint8Array, parsed: ParsedJpeg): Block[] {
  const blocks: Block[] = [{ label: "SOI", size: 2, role: "structure" }];
  for (const s of parsed.segments) {
    const [label, location] = BLOCK_LABELS[s.kind];
    const role = s.kind === "image" || s.kind === "jfif" || s.kind === "adobe" || s.kind === "mpf" ? "structure" : "metadata";
    const last = blocks[blocks.length - 1]!;
    if (last.label === label && last.location === location) last.size += s.end - s.start;
    else blocks.push({ label, size: s.end - s.start, role, ...(location ? { location } : {}) });
  }
  blocks.push({ label: "Données image", size: bytes.length - parsed.scanStart, role: "image" });
  return blocks;
}

function xmpSummary(xml: string, location: string): Finding {
  return {
    kind: "xmp",
    severity: "info",
    generative: false,
    location,
    title: "Paquet XMP",
    detail: `${xml.length} caractères (titre, mots-clés, droits, réglages)`,
    removedBy: ["all"],
    credits: creditsFromXmp(xml),
  };
}

function segment(marker: number, body: Uint8Array): Uint8Array {
  if (body.length + 2 > 0xffff) throw new ParseError("JPEG segment too large");
  return concat([new Uint8Array([0xff, marker]), be16(body.length + 2), body]);
}

const KEEP_IN_ALL: SegmentKind[] = ["jfif", "icc", "mpf", "adobe", "image"];

function clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions): Uint8Array {
  const parsed = parse(bytes);
  const { segments } = parsed;
  const ext = extendedXmp(bytes, segments);
  const dropExtended = mode === "all" || (ext !== "" && containsXmpTargets(ext));
  const out: Uint8Array[] = [bytes.subarray(0, 2)];
  let mpfIndex = -1;
  let mpfWrittenEnd = 0;
  let written = 2;

  const push = (part: Uint8Array) => {
    out.push(part);
    written += part.length;
  };

  for (const s of segments) {
    const original = bytes.subarray(s.start, s.end);
    const p = payload(bytes, s);
    if (s.kind === "mpf") {
      mpfIndex = out.length;
      push(original);
      mpfWrittenEnd = written;
      continue;
    }
    if (mode === "all") {
      if (KEEP_IN_ALL.includes(s.kind)) push(original);
      else if (s.kind === "exif") {
        const info = parseExif(p.subarray(EXIF_ID.length));
        if (info && info.orientation !== 1) push(segment(0xe1, concat([p.subarray(0, EXIF_ID.length), orientationOnlyTiff(info.orientation)])));
      }
      continue;
    }
    switch (s.kind) {
      case "jumbf":
        break;
      case "xmp-ext":
        if (!dropExtended) push(original);
        break;
      case "xmp": {
        const xml = utf8(p.subarray(XMP_ID.length));
        let cleaned = cleanXmpTargeted(xml, options);
        if (dropExtended) cleaned = cleaned.replace(/\s[\w-]+:HasExtendedXMP\s*=\s*("[^"]*"|'[^']*')/g, "");
        if (cleaned === xml) push(original);
        else push(segment(0xe1, concat([p.subarray(0, XMP_ID.length), new TextEncoder().encode(cleaned)])));
        break;
      }
      case "exif": {
        const tiff = p.subarray(EXIF_ID.length);
        const ranges = targetedExifRanges(tiff, options.removeSoftware);
        if (ranges.length === 0) push(original);
        else push(segment(0xe1, concat([p.subarray(0, EXIF_ID.length), blankExifRanges(tiff, ranges)])));
        break;
      }
      case "comment":
        if (!AI_GENERATOR_TEXT_PATTERN.test(latin1(p))) push(original);
        break;
      default:
        push(original);
    }
  }
  if (mpfIndex >= 0) {
    const mpf = segments.find((s) => s.kind === "mpf")!;
    const removedAfterMpf = parsed.scanStart - mpf.end - (written - mpfWrittenEnd);
    if (removedAfterMpf !== 0) out[mpfIndex] = shiftMpf(out[mpfIndex]!, removedAfterMpf);
  }
  out.push(bytes.subarray(parsed.scanStart));
  return concat(out);
}

/**
 * MPF entry offsets count from the MPF header to the secondary images after EOI.
 * If the cleaner removes bytes after the MPF segment, the offsets must move back by the same count.
 */
function shiftMpf(seg: Uint8Array, delta: number): Uint8Array {
  const out = seg.slice();
  const t = 8;
  const le = out[t] === 0x49;
  const r16 = (o: number) => (le ? out[o]! | (out[o + 1]! << 8) : (out[o]! << 8) | out[o + 1]!);
  const r32 = (o: number) =>
    (le
      ? out[o]! | (out[o + 1]! << 8) | (out[o + 2]! << 16) | (out[o + 3]! << 24)
      : (out[o]! << 24) | (out[o + 1]! << 16) | (out[o + 2]! << 8) | out[o + 3]!) >>> 0;
  const w32 = (o: number, v: number) => {
    const b = le ? [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24] : [v >>> 24, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
    out.set(b, o);
  };
  const ifd = t + r32(t + 4);
  const count = r16(ifd);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (r16(e) !== 0xb002) continue;
    const entries = t + r32(e + 8);
    const n = r32(e + 4) / 16;
    for (let k = 0; k < n; k++) {
      const offsetField = entries + k * 16 + 8;
      const value = r32(offsetField);
      if (value !== 0) w32(offsetField, value - delta);
    }
  }
  return out;
}

export const jpeg: FormatHandler = {
  format: "jpeg",
  matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  audit,
  clean,
};
