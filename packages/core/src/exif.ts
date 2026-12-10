import { concat, latin1 } from "./bytes";
import { AI_GENERATOR_TEXT_PATTERN, AI_TOOL_PATTERN } from "./sources";
import type { Finding } from "./types";

export interface ExifRange {
  tag: number;
  ifd: "0" | "exif";
  offset: number;
  length: number;
  value: string;
}

export interface ExifInfo {
  littleEndian: boolean;
  orientation: number;
  ranges: ExifRange[];
}

const ASCII_TAGS: Record<number, string> = {
  0x010e: "ImageDescription",
  0x010f: "Make",
  0x0110: "Model",
  0x0131: "Software",
  0x013b: "Artist",
  0x8298: "Copyright",
  0x9286: "UserComment",
};

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

/** Parses a TIFF header and the IFD0 and Exif IFD entries that matter to the audit. Offsets are relative to `tiff`. */
/** EXIF says ASCII, but most software writes UTF-8. Decode UTF-8 if it is valid, else Latin-1. */
function exifText(raw: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    return latin1(raw);
  }
}

export function parseExif(tiff: Uint8Array): ExifInfo | null {
  if (tiff.length < 8) return null;
  const le = tiff[0] === 0x49 && tiff[1] === 0x49;
  if (!le && !(tiff[0] === 0x4d && tiff[1] === 0x4d)) return null;
  const u16 = (o: number) => (le ? tiff[o]! | (tiff[o + 1]! << 8) : (tiff[o]! << 8) | tiff[o + 1]!);
  const u32 = (o: number) =>
    (le
      ? tiff[o]! | (tiff[o + 1]! << 8) | (tiff[o + 2]! << 16) | (tiff[o + 3]! << 24)
      : (tiff[o]! << 24) | (tiff[o + 1]! << 16) | (tiff[o + 2]! << 8) | tiff[o + 3]!) >>> 0;
  const info: ExifInfo = { littleEndian: le, orientation: 1, ranges: [] };

  const readIfd = (offset: number, ifd: "0" | "exif") => {
    if (offset + 2 > tiff.length) return;
    const count = u16(offset);
    for (let i = 0; i < count; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > tiff.length) return;
      const tag = u16(e);
      const type = u16(e + 2);
      const n = u32(e + 4);
      const size = (TYPE_SIZE[type] ?? 1) * n;
      const valueOffset = size <= 4 ? e + 8 : u32(e + 8);
      if (tag === 0x0112 && type === 3) info.orientation = u16(e + 8);
      if (tag === 0x8769 && ifd === "0") readIfd(u32(e + 8), "exif");
      if (ASCII_TAGS[tag] && valueOffset + size <= tiff.length) {
        const raw = tiff.subarray(valueOffset, valueOffset + size);
        const value = tag === 0x9286 ? latin1(raw, 8).replace(/\0/g, "") : exifText(raw).replace(/\0+$/, "");
        info.ranges.push({ tag, ifd, offset: valueOffset, length: size, value: value.trim() });
      }
    }
  };
  readIfd(u32(4), "0");
  return info;
}

export function exifTagName(tag: number): string {
  return ASCII_TAGS[tag] ?? `0x${tag.toString(16)}`;
}

function isSdParameters(value: string): boolean {
  return /Steps:\s*\d+.*Sampler:/s.test(value) || /negative prompt:/i.test(value);
}

export function analyzeExif(tiff: Uint8Array, location: string): Finding[] {
  const info = parseExif(tiff);
  if (!info) return [];
  const findings: Finding[] = [];
  for (const r of info.ranges) {
    if (!r.value) continue;
    if (r.tag === 0x0131) {
      const ai = AI_TOOL_PATTERN.test(r.value);
      findings.push({
        kind: "software",
        severity: ai ? "ai-label" : "info",
        generative: ai,
        location: `${location} · Software`,
        title: "Logiciel (EXIF Software)",
        detail: ai
          ? r.value
          : `${r.value}. Un cas signalé chez Adobe associe ce seul champ à un label IA (non confirmé).`,
        tool: r.value,
        removedBy: ["targeted", "all"],
      });
    } else if ((r.tag === 0x9286 || r.tag === 0x010e) && (isSdParameters(r.value) || AI_GENERATOR_TEXT_PATTERN.test(r.value))) {
      findings.push({
        kind: "ai-generator-text",
        severity: "provenance",
        generative: true,
        location: `${location} · ${exifTagName(r.tag)}`,
        title: "Paramètres d'un générateur d'images",
        detail: r.value.slice(0, 300),
        removedBy: ["targeted", "all"],
      });
    }
  }
  const copyright = info.ranges.find((r) => r.tag === 0x8298)?.value || undefined;
  const artist = info.ranges.find((r) => r.tag === 0x013b)?.value || undefined;
  const described = info.ranges.filter((r) => r.value && r.tag !== 0x0131).map((r) => `${exifTagName(r.tag)}: ${r.value.slice(0, 60)}`);
  findings.push({
    kind: "exif",
    severity: "info",
    generative: false,
    location,
    title: "Données EXIF",
    detail: described.length ? described.join("; ") : "Réglages de prise de vue et données techniques",
    removedBy: ["all"],
    credits: {
      ...(copyright ? { copyright } : {}),
      ...(artist ? { author: artist } : {}),
    },
  });
  return findings;
}

/** Returns the ranges that targeted mode blanks in place. Blank values keep every IFD offset valid. */
export function targetedExifRanges(tiff: Uint8Array, removeSoftware: boolean): ExifRange[] {
  const info = parseExif(tiff);
  if (!info) return [];
  return info.ranges.filter((r) => {
    if (r.tag === 0x0131) return removeSoftware || AI_TOOL_PATTERN.test(r.value);
    if (r.tag === 0x9286 || r.tag === 0x010e) return isSdParameters(r.value) || AI_GENERATOR_TEXT_PATTERN.test(r.value);
    return false;
  });
}

export function blankExifRanges(tiff: Uint8Array, ranges: ExifRange[]): Uint8Array {
  const out = tiff.slice();
  for (const r of ranges) {
    if (r.tag === 0x9286) out.fill(0, r.offset + 8, r.offset + r.length);
    else out.fill(0, r.offset, r.offset + r.length);
  }
  return out;
}

/** Builds a minimal big-endian TIFF block that holds only the Orientation tag. */
export function orientationOnlyTiff(orientation: number): Uint8Array {
  return concat([
    new Uint8Array([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8]),
    new Uint8Array([0, 1]),
    new Uint8Array([0x01, 0x12, 0x00, 0x03, 0, 0, 0, 1, (orientation >> 8) & 0xff, orientation & 0xff, 0, 0]),
    new Uint8Array([0, 0, 0, 0]),
  ]);
}

export function emptyTiff(): Uint8Array {
  return new Uint8Array([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0]);
}
