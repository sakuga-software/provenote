import { audit, clean, DEFAULT_OPTIONS, WATERMARK_NOTICE } from "./index";
import type { CleanMode } from "./types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < clean.length; i++) {
    buffer = (buffer << 6) | ALPHABET.indexOf(clean[i]!);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out.subarray(0, o);
}

function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]!;
    out += i + 1 < bytes.length ? ALPHABET[(n >> 6) & 63]! : "=";
    out += i + 2 < bytes.length ? ALPHABET[n & 63]! : "=";
  }
  return out;
}

class Utf8Encoder {
  encode(text: string): Uint8Array {
    const bytes = unescape(encodeURIComponent(text));
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
    return out;
  }
}

class Utf8Decoder {
  decode(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    try {
      return decodeURIComponent(escape(binary));
    } catch {
      return binary;
    }
  }
}

const g = globalThis as Record<string, unknown>;
g.TextEncoder ??= Utf8Encoder;
g.TextDecoder ??= Utf8Decoder;

/** JSON bridge for the macOS app. JavaScriptCore passes strings, so files travel as base64. */
export function auditBase64(data: string): string {
  return JSON.stringify(audit(fromBase64(data)));
}

export function cleanBase64(data: string, mode: CleanMode, removeSoftware: boolean = DEFAULT_OPTIONS.removeSoftware): string {
  const result = clean(fromBase64(data), mode, { removeSoftware });
  return JSON.stringify({ ...result, bytes: toBase64(result.bytes) });
}

export const watermarkNotice = WATERMARK_NOTICE;
