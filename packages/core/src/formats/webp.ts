import { creditsFromXmp } from "../credits";
import { analyzeC2pa } from "../c2pa";
import { ParseError, ascii, concat, latin1, le32, startsWith, u32le, utf8 } from "../bytes";
import { analyzeExif, blankExifRanges, orientationOnlyTiff, parseExif, targetedExifRanges } from "../exif";
import { Sha256 } from "../hash";
import type { Block, CleanMode, Finding } from "../types";
import { analyzeXmp, cleanXmpTargeted } from "../xmp";
import type { CleanOptions, FormatHandler } from "./handler";

const FLAG_EXIF = 0x08;
const FLAG_XMP = 0x04;
const METADATA = new Set(["EXIF", "XMP ", "C2PA"]);

interface Chunk {
  type: string;
  start: number;
  end: number;
  data: Uint8Array;
}

function parse(bytes: Uint8Array): Chunk[] {
  if (!startsWith(bytes, "RIFF") || !startsWith(bytes, "WEBP", 8)) throw new ParseError("Not a WebP file");
  const chunks: Chunk[] = [];
  const riffEnd = Math.min(bytes.length, 8 + u32le(bytes, 4));
  let o = 12;
  while (o + 8 <= riffEnd) {
    const size = u32le(bytes, o + 4);
    const end = o + 8 + size + (size & 1);
    if (o + 8 + size > bytes.length) throw new ParseError("Truncated WebP chunk");
    chunks.push({ type: latin1(bytes, o, o + 4), start: o, end: Math.min(end, bytes.length), data: bytes.subarray(o + 8, o + 8 + size) });
    o = end;
  }
  return chunks;
}

function tiffOf(data: Uint8Array): { prefix: Uint8Array; tiff: Uint8Array } {
  const skip = startsWith(data, "Exif\0\0") ? 6 : 0;
  return { prefix: data.subarray(0, skip), tiff: data.subarray(skip) };
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  return concat([ascii(type), le32(data.length), data, data.length & 1 ? new Uint8Array(1) : new Uint8Array(0)]);
}

function audit(bytes: Uint8Array) {
  const findings: Finding[] = [];
  const hash = new Sha256();
  const layout: Block[] = [{ label: "RIFF", size: 12, role: "structure" }];
  for (const c of parse(bytes)) {
    const isImage = c.type === "VP8 " || c.type === "VP8L" || c.type === "ALPH" || c.type === "ANMF";
    layout.push({
      label: isImage ? "Données image" : c.type === "C2PA" ? "C2PA" : c.type.trim(),
      size: c.end - c.start,
      role: isImage ? "image" : METADATA.has(c.type) ? "metadata" : "structure",
      ...(METADATA.has(c.type) ? { location: `chunk ${c.type.trim()}` } : {}),
    });
    const location = `chunk ${c.type.trim()}`;
    if (c.type === "VP8X") hash.update(c.data.subarray(4));
    else if (!METADATA.has(c.type)) hash.update(bytes.subarray(c.start, c.end));
    if (c.type === "C2PA") findings.push(analyzeC2pa(c.data, location));
    else if (c.type === "EXIF") findings.push(...analyzeExif(tiffOf(c.data).tiff, location));
    else if (c.type === "XMP ") {
      const xml = utf8(c.data);
      findings.push(...analyzeXmp(xml, location));
      findings.push({ kind: "xmp", severity: "info", generative: false, location, title: "Paquet XMP", detail: `${xml.length} caractères`, removedBy: ["all"], credits: creditsFromXmp(xml) });
    }
  }
  return { findings, imageDigest: hash.hex(), warnings: [], layout };
}

function clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions): Uint8Array {
  const parts: Uint8Array[] = [];
  let hasExif = false;
  let hasXmp = false;
  let vp8xIndex = -1;
  for (const c of parse(bytes)) {
    const original = bytes.subarray(c.start, c.end);
    if (c.type === "VP8X") {
      vp8xIndex = parts.length;
      parts.push(original.slice());
      continue;
    }
    if (!METADATA.has(c.type)) {
      parts.push(original);
      continue;
    }
    if (c.type === "C2PA") continue;
    if (c.type === "EXIF") {
      const { prefix, tiff } = tiffOf(c.data);
      if (mode === "all") {
        const info = parseExif(tiff);
        if (info && info.orientation !== 1) {
          parts.push(chunk("EXIF", orientationOnlyTiff(info.orientation)));
          hasExif = true;
        }
        continue;
      }
      const ranges = targetedExifRanges(tiff, options.removeSoftware);
      parts.push(ranges.length ? chunk("EXIF", concat([prefix, blankExifRanges(tiff, ranges)])) : original);
      hasExif = true;
      continue;
    }
    if (mode === "all") continue;
    const xml = utf8(c.data);
    const cleaned = cleanXmpTargeted(xml, options);
    parts.push(cleaned === xml ? original : chunk("XMP ", new TextEncoder().encode(cleaned)));
    hasXmp = true;
  }
  if (vp8xIndex >= 0) {
    const vp8x = parts[vp8xIndex]!;
    let flags = vp8x[8]! & ~(FLAG_EXIF | FLAG_XMP);
    if (hasExif) flags |= FLAG_EXIF;
    if (hasXmp) flags |= FLAG_XMP;
    vp8x[8] = flags;
  }
  const body = concat(parts);
  return concat([ascii("RIFF"), le32(body.length + 4), ascii("WEBP"), body]);
}

export const webp: FormatHandler = {
  format: "webp",
  matches: (b) => startsWith(b, "RIFF") && startsWith(b, "WEBP", 8),
  audit,
  clean,
};
