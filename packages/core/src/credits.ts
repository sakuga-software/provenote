import type { Credits } from "./types";

function clean(value: string | undefined): string | undefined {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text : undefined;
}

function decodeEntities(text: string): string {
  return text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function xmpList(xml: string, property: string): string | undefined {
  const element = new RegExp(`<dc:${property}\\b[^>]*>([\\s\\S]*?)</dc:${property}>`).exec(xml)?.[1];
  const item = element && /<rdf:li\b[^>]*>([\s\S]*?)<\/rdf:li>/.exec(element)?.[1];
  return clean(item && decodeEntities(item));
}

export function creditsFromXmp(xml: string): Credits {
  const copyright = xmpList(xml, "rights");
  const author = xmpList(xml, "creator");
  return { ...(copyright ? { copyright } : {}), ...(author ? { author } : {}) };
}

/** Reads IPTC-IIM records 2:116 (copyright) and 2:80 (by-line). */
export function creditsFromIim(bytes: Uint8Array): Credits {
  const out: Credits = {};
  for (let i = 0; i + 5 <= bytes.length; i++) {
    if (bytes[i] !== 0x1c || bytes[i + 1] !== 0x02) continue;
    const tag = bytes[i + 2]!;
    const length = (bytes[i + 3]! << 8) | bytes[i + 4]!;
    if (length > 0x7fff || i + 5 + length > bytes.length) continue;
    const value = clean(new TextDecoder().decode(bytes.subarray(i + 5, i + 5 + length)));
    if (tag === 116 && value && !out.copyright) out.copyright = value;
    if (tag === 80 && value && !out.author) out.author = value;
    i += 4 + length;
  }
  return out;
}

export function mergeCredits(list: (Credits | undefined)[]): Credits {
  const out: Credits = {};
  for (const c of list) {
    if (!out.copyright && c?.copyright) out.copyright = c.copyright;
    if (!out.author && c?.author) out.author = c.author;
  }
  return out;
}
