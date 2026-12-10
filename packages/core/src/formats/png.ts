import { creditsFromXmp } from "../credits";
import { analyzeC2pa } from "../c2pa";
import { ParseError, ascii, be32, concat, latin1, startsWith, u32be, utf8 } from "../bytes";
import { analyzeExif, blankExifRanges, orientationOnlyTiff, parseExif, targetedExifRanges } from "../exif";
import { Sha256, crc32 } from "../hash";
import { AI_GENERATOR_TEXT_PATTERN, AI_TOOL_PATTERN } from "../sources";
import type { Block, CleanMode, Finding } from "../types";
import { analyzeXmp, cleanXmpTargeted } from "../xmp";
import type { CleanOptions, FormatHandler } from "./handler";

const SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const METADATA_TYPES = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "caBX", "tIME"]);
const AI_TEXT_KEYS = new Set(["parameters", "prompt", "workflow", "dream", "sd-metadata", "invokeai_metadata", "generation_data", "comment"]);

interface Chunk {
  type: string;
  start: number;
  end: number;
  data: Uint8Array;
}

interface TextChunk {
  keyword: string;
  text: string | null;
  compressed: boolean;
}

function parse(bytes: Uint8Array): Chunk[] {
  if (!startsWith(bytes, SIGNATURE)) throw new ParseError("Not a PNG file");
  const chunks: Chunk[] = [];
  let o = 8;
  while (o + 12 <= bytes.length) {
    const length = u32be(bytes, o);
    const type = latin1(bytes, o + 4, o + 8);
    const end = o + 12 + length;
    if (end > bytes.length) throw new ParseError("Truncated PNG chunk");
    chunks.push({ type, start: o, end, data: bytes.subarray(o + 8, o + 8 + length) });
    o = end;
    if (type === "IEND") break;
  }
  return chunks;
}

function readText(c: Chunk): TextChunk {
  const zero = c.data.indexOf(0);
  const keyword = latin1(c.data, 0, zero < 0 ? c.data.length : zero);
  if (c.type === "tEXt") return { keyword, text: latin1(c.data, zero + 1), compressed: false };
  if (c.type === "zTXt") return { keyword, text: null, compressed: true };
  const compressed = c.data[zero + 1] === 1;
  let p = zero + 3;
  p = c.data.indexOf(0, p) + 1;
  p = c.data.indexOf(0, p) + 1;
  return { keyword, text: compressed ? null : utf8(c.data.subarray(p)), compressed };
}

function isXmp(t: TextChunk): boolean {
  return t.keyword === "XML:com.adobe.xmp";
}

function isAiText(t: TextChunk): boolean {
  const key = t.keyword.toLowerCase();
  if (key === "software") return t.text !== null && AI_TOOL_PATTERN.test(t.text);
  if (AI_TEXT_KEYS.has(key)) return key !== "comment" || AI_GENERATOR_TEXT_PATTERN.test(t.text ?? "") || /"(prompt|steps|sampler|seed)"/i.test(t.text ?? "");
  return t.text !== null && AI_GENERATOR_TEXT_PATTERN.test(t.text);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = ascii(type);
  return concat([be32(data.length), typeBytes, data, be32(crc32(typeBytes, data))]);
}

function xmpChunk(original: Chunk, xml: string): Uint8Array {
  const t = original.data;
  const zero = t.indexOf(0);
  let p = zero + 3;
  p = t.indexOf(0, p) + 1;
  p = t.indexOf(0, p) + 1;
  return chunk("iTXt", concat([t.subarray(0, p), new TextEncoder().encode(xml)]));
}

function audit(bytes: Uint8Array) {
  const chunks = parse(bytes);
  const findings: Finding[] = [];
  const hash = new Sha256();
  for (const c of chunks) {
    if (!METADATA_TYPES.has(c.type)) hash.update(bytes.subarray(c.start, c.end));
    const location = `chunk ${c.type}`;
    if (c.type === "caBX") findings.push(analyzeC2pa(c.data, location));
    else if (c.type === "eXIf") findings.push(...analyzeExif(c.data, location));
    else if (c.type === "tEXt" || c.type === "zTXt" || c.type === "iTXt") {
      const t = readText(c);
      const where = `${location} « ${t.keyword} »`;
      if (isXmp(t) && t.text !== null) {
        findings.push(...analyzeXmp(t.text, where));
        findings.push({ kind: "xmp", severity: "info", generative: false, location: where, title: "Paquet XMP", detail: `${t.text.length} caractères`, removedBy: ["all"], credits: creditsFromXmp(t.text) });
      } else if (isAiText(t)) {
        findings.push({
          kind: "ai-generator-text",
          severity: "provenance",
          generative: true,
          location: where,
          title: "Paramètres d'un générateur d'images",
          detail: (t.text ?? "(texte compressé)").slice(0, 300),
          removedBy: ["targeted", "all"],
        });
      } else {
        const software = t.keyword === "Software";
        findings.push({
          kind: software ? "software" : "other-metadata",
          severity: "info",
          generative: false,
          location: where,
          title: software ? "Logiciel (PNG Software)" : "Texte PNG",
          detail: (t.text ?? "(texte compressé)").slice(0, 200),
          ...(software && t.text ? { tool: t.text } : {}),
          removedBy: software ? ["targeted", "all"] : ["all"],
        });
      }
    } else if (c.type === "tIME") {
      findings.push({ kind: "other-metadata", severity: "info", generative: false, location, title: "Date de modification PNG", detail: "", removedBy: ["all"] });
    }
  }
  const layout: Block[] = [];
  for (const c of chunks) {
    const role = c.type === "IDAT" ? "image" : METADATA_TYPES.has(c.type) ? "metadata" : "structure";
    const label = c.type === "IDAT" ? "Données image" : c.type === "caBX" ? "C2PA" : c.type;
    const last = layout[layout.length - 1];
    if (last && last.label === label) last.size += c.end - c.start;
    else layout.push({ label, size: c.end - c.start, role, ...(role === "metadata" ? { location: `chunk ${c.type}` } : {}) });
  }
  return { findings, imageDigest: hash.hex(), warnings: [], layout };
}

function clean(bytes: Uint8Array, mode: CleanMode, options: CleanOptions): Uint8Array {
  const chunks = parse(bytes);
  const out: Uint8Array[] = [bytes.subarray(0, 8)];
  for (const c of chunks) {
    const original = bytes.subarray(c.start, c.end);
    if (!METADATA_TYPES.has(c.type)) {
      out.push(original);
      continue;
    }
    if (mode === "all") {
      if (c.type === "eXIf") {
        const info = parseExif(c.data);
        if (info && info.orientation !== 1) out.push(chunk("eXIf", orientationOnlyTiff(info.orientation)));
      }
      continue;
    }
    if (c.type === "caBX") continue;
    if (c.type === "eXIf") {
      const ranges = targetedExifRanges(c.data, options.removeSoftware);
      out.push(ranges.length ? chunk("eXIf", blankExifRanges(c.data, ranges)) : original);
      continue;
    }
    if (c.type === "tIME") {
      out.push(original);
      continue;
    }
    const t = readText(c);
    if (isXmp(t)) {
      if (t.text === null) continue;
      const cleaned = cleanXmpTargeted(t.text, options);
      out.push(cleaned === t.text ? original : xmpChunk(c, cleaned));
    } else if (isAiText(t)) {
      continue;
    } else if (t.keyword === "Software" && options.removeSoftware) {
      continue;
    } else {
      out.push(original);
    }
  }
  return concat(out);
}

export const png: FormatHandler = {
  format: "png",
  matches: (b) => startsWith(b, SIGNATURE),
  audit,
  clean,
};
