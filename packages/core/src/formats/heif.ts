import { creditsFromXmp } from "../credits";
import { analyzeC2pa } from "../c2pa";
import { ParseError, ascii, latin1, startsWith, u16be, u32be, u64be, utf8 } from "../bytes";
import { analyzeExif, blankExifRanges, emptyTiff, targetedExifRanges } from "../exif";
import { Sha256 } from "../hash";
import type { Block, CleanMode, Finding } from "../types";
import { EMPTY_XMP, analyzeXmp, cleanXmpTargeted, padXmpTo } from "../xmp";
import type { CleanOptions, FormatHandler } from "./handler";

const C2PA_UUID = "d8fec3d61b0e483c92975828877ec481";
const XMP_UUID = "be7acfcb97a942e89c71999491e3afac";

interface Box {
  type: string;
  start: number;
  headerEnd: number;
  end: number;
  uuid?: string;
}

interface Extent {
  offset: number;
  length: number;
}

interface MetadataItem {
  id: number;
  kind: "exif" | "xmp";
  extents: Extent[];
}

interface ParsedHeif {
  boxes: Box[];
  items: MetadataItem[];
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function readBoxes(bytes: Uint8Array, start: number, end: number): Box[] {
  const boxes: Box[] = [];
  let o = start;
  while (o + 8 <= end) {
    let size = u32be(bytes, o);
    const type = latin1(bytes, o + 4, o + 8);
    let header = 8;
    if (size === 1) {
      size = u64be(bytes, o + 8);
      header = 16;
    } else if (size === 0) size = end - o;
    if (size < header || o + size > end) throw new ParseError(`Bad box ${type} at ${o}`);
    const box: Box = { type, start: o, headerEnd: o + header, end: o + size };
    if (type === "uuid") {
      box.uuid = hex(bytes.subarray(o + header, o + header + 16));
      box.headerEnd += 16;
    }
    boxes.push(box);
    o += size;
  }
  return boxes;
}

function readSized(bytes: Uint8Array, o: number, size: number): number {
  if (size === 0) return 0;
  if (size === 4) return u32be(bytes, o);
  if (size === 8) return u64be(bytes, o);
  throw new ParseError(`Unsupported iloc field size ${size}`);
}

function parse(bytes: Uint8Array): ParsedHeif {
  if (!startsWith(bytes, "ftyp", 4)) throw new ParseError("Not an ISO-BMFF file");
  const boxes = readBoxes(bytes, 0, bytes.length);
  const meta = boxes.find((b) => b.type === "meta");
  if (!meta) return { boxes, items: [] };
  const children = readBoxes(bytes, meta.headerEnd + 4, meta.end);
  const types = new Map<number, "exif" | "xmp">();
  const iinf = children.find((b) => b.type === "iinf");
  if (iinf) {
    const version = bytes[iinf.headerEnd]!;
    const first = iinf.headerEnd + 4 + (version === 0 ? 2 : 4);
    for (const infe of readBoxes(bytes, first, iinf.end).filter((b) => b.type === "infe")) {
      const v = bytes[infe.headerEnd]!;
      if (v < 2) continue;
      let p = infe.headerEnd + 4;
      const id = v === 2 ? u16be(bytes, p) : u32be(bytes, p);
      p += (v === 2 ? 2 : 4) + 2;
      const itemType = latin1(bytes, p, p + 4);
      p += 4;
      p = bytes.indexOf(0, p) + 1;
      if (itemType === "Exif") types.set(id, "exif");
      if (itemType === "mime") {
        const contentType = latin1(bytes, p, bytes.indexOf(0, p));
        if (contentType === "application/rdf+xml") types.set(id, "xmp");
      }
    }
  }
  const idat = children.find((b) => b.type === "idat");
  const iloc = children.find((b) => b.type === "iloc");
  const items: MetadataItem[] = [];
  if (iloc) {
    let p = iloc.headerEnd;
    const version = bytes[p]!;
    p += 4;
    const offsetSize = bytes[p]! >> 4;
    const lengthSize = bytes[p]! & 0x0f;
    const baseOffsetSize = bytes[p + 1]! >> 4;
    const indexSize = version === 1 || version === 2 ? bytes[p + 1]! & 0x0f : 0;
    p += 2;
    const count = version < 2 ? u16be(bytes, p) : u32be(bytes, p);
    p += version < 2 ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const id = version < 2 ? u16be(bytes, p) : u32be(bytes, p);
      p += version < 2 ? 2 : 4;
      let method = 0;
      if (version === 1 || version === 2) {
        method = u16be(bytes, p) & 0x0f;
        p += 2;
      }
      p += 2;
      const base = readSized(bytes, p, baseOffsetSize);
      p += baseOffsetSize;
      const extentCount = u16be(bytes, p);
      p += 2;
      const extents: Extent[] = [];
      for (let e = 0; e < extentCount; e++) {
        p += indexSize;
        const offset = readSized(bytes, p, offsetSize);
        p += offsetSize;
        const length = readSized(bytes, p, lengthSize);
        p += lengthSize;
        const origin = method === 1 && idat ? idat.headerEnd : 0;
        extents.push({ offset: origin + base + offset, length });
      }
      const kind = types.get(id);
      if (kind && (method === 0 || method === 1)) items.push({ id, kind, extents });
    }
  }
  return { boxes, items };
}

function gather(bytes: Uint8Array, extents: Extent[]): Uint8Array {
  const total = extents.reduce((s, e) => s + e.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const e of extents) {
    out.set(bytes.subarray(e.offset, e.offset + e.length), o);
    o += e.length;
  }
  return out;
}

function scatter(target: Uint8Array, extents: Extent[], data: Uint8Array): void {
  let o = 0;
  for (const e of extents) {
    target.set(data.subarray(o, o + e.length), e.offset);
    o += e.length;
  }
}

function exifTiffStart(data: Uint8Array): number {
  return 4 + u32be(data, 0);
}

function metadataRanges(parsed: ParsedHeif): Extent[] {
  const ranges: Extent[] = parsed.items.flatMap((i) => i.extents);
  for (const b of parsed.boxes) {
    if (b.uuid === C2PA_UUID || b.uuid === XMP_UUID || (b.type === "free" && b.end - b.start > 8)) {
      ranges.push({ offset: b.start, length: b.end - b.start });
    }
  }
  return ranges.sort((a, b) => a.offset - b.offset);
}

function digest(bytes: Uint8Array, parsed: ParsedHeif): string {
  const hash = new Sha256();
  let o = 0;
  for (const r of metadataRanges(parsed)) {
    if (r.offset > o) hash.update(bytes.subarray(o, r.offset));
    o = Math.max(o, r.offset + r.length);
  }
  hash.update(bytes.subarray(o));
  return hash.hex();
}

function audit(bytes: Uint8Array) {
  const parsed = parse(bytes);
  const findings: Finding[] = [];
  for (const b of parsed.boxes) {
    if (b.uuid === C2PA_UUID) findings.push(analyzeC2pa(bytes.subarray(b.headerEnd, b.end), "boîte uuid C2PA"));
    if (b.uuid === XMP_UUID) findings.push(...analyzeXmp(utf8(bytes.subarray(b.headerEnd, b.end)), "boîte uuid XMP"));
  }
  for (const item of parsed.items) {
    const data = gather(bytes, item.extents);
    if (item.kind === "exif") findings.push(...analyzeExif(data.subarray(exifTiffStart(data)), `élément Exif #${item.id}`));
    else {
      const xml = utf8(data);
      const location = `élément XMP #${item.id}`;
      findings.push(...analyzeXmp(xml, location));
      if (/<rdf:Description/.test(xml))
        findings.push({ kind: "xmp", severity: "info", generative: false, location, title: "Paquet XMP", detail: `${xml.length} caractères`, removedBy: ["all"], credits: creditsFromXmp(xml) });
    }
  }
  const layout: Block[] = parsed.boxes.map((b) => {
    if (b.uuid === C2PA_UUID) return { label: "C2PA", size: b.end - b.start, role: "metadata", location: "boîte uuid C2PA" };
    if (b.uuid === XMP_UUID) return { label: "XMP", size: b.end - b.start, role: "metadata", location: "boîte uuid XMP" };
    if (b.type === "mdat") return { label: "Données image", size: b.end - b.start, role: "image" };
    return { label: b.type, size: b.end - b.start, role: "structure" };
  });
  for (const item of parsed.items) {
    layout.push({
      label: item.kind === "exif" ? "EXIF" : "XMP",
      size: item.extents.reduce((s, e) => s + e.length, 0),
      role: "metadata",
      location: `élément ${item.kind === "exif" ? "Exif" : "XMP"} #${item.id}`,
    });
  }
  return { findings, imageDigest: digest(bytes, parsed), warnings: [], layout };
}

/** HEIF item locations are absolute file offsets. The cleaner keeps every byte position and only overwrites metadata. */
function clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions): Uint8Array {
  const parsed = parse(bytes);
  const out = bytes.slice();
  for (const b of parsed.boxes) {
    if (b.uuid !== C2PA_UUID && !(mode === "all" && b.uuid === XMP_UUID)) continue;
    out.set(ascii("free"), b.start + 4);
    out.fill(0, b.headerEnd - 16, b.end);
  }
  for (const item of parsed.items) {
    const data = gather(bytes, item.extents);
    if (item.kind === "exif") {
      const start = exifTiffStart(data);
      const tiff = data.subarray(start);
      const next = data.slice();
      if (mode === "all") {
        next.fill(0, start);
        next.set(emptyTiff().subarray(0, Math.min(14, tiff.length)), start);
      } else {
        const ranges = targetedExifRanges(tiff, options.removeSoftware);
        if (ranges.length === 0) continue;
        next.set(blankExifRanges(tiff, ranges), start);
      }
      scatter(out, item.extents, next);
    } else {
      const xml = utf8(data);
      const cleaned = mode === "all" ? EMPTY_XMP : cleanXmpTargeted(xml, options);
      if (cleaned === xml) continue;
      const padded = padXmpTo(new TextEncoder().encode(cleaned), data.length);
      if (padded) scatter(out, item.extents, padded);
    }
  }
  return out;
}

export const heif: FormatHandler = {
  format: "heif",
  matches: (b) => startsWith(b, "ftyp", 4) && /^(heic|heix|hevc|heim|heis|mif1|msf1|avif|avis)$/.test(latin1(b, 8, 12)),
  audit,
  clean,
};
