import { audit, clean } from "./index";
import type { CleanMode } from "./types";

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

/** Bridge for the macOS app. The app passes a `Uint8Array` that shares memory with its `Data`, and gets JSON back. */
export function auditBytes(bytes: Uint8Array, removeSoftware: boolean): string {
  return JSON.stringify(audit(bytes, { removeSoftware }));
}

export function cleanBytes(bytes: Uint8Array, mode: CleanMode, removeSoftware: boolean): { json: string; bytes: Uint8Array } {
  const result = clean(bytes, mode, { removeSoftware });
  return { json: JSON.stringify({ ...result, bytes: null }), bytes: result.bytes };
}
