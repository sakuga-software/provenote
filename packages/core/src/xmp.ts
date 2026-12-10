import { AI_TOOL_PATTERN, GENERATIVE_SOURCE_TYPES, POSSIBLY_GENERATIVE_SOURCE_TYPES, SOURCE_TYPE_LABELS, sourceTypeName } from "./sources";
import type { Finding } from "./types";

const NS = {
  iptcExt: "http://iptc.org/std/Iptc4xmpExt/2008-02-29/",
  dcterms: "http://purl.org/dc/terms/",
  xmp: "http://ns.adobe.com/xap/1.0/",
  xmpMM: "http://ns.adobe.com/xap/1.0/mm/",
  crs: "http://ns.adobe.com/camera-raw-settings/1.0/",
  photoshop: "http://ns.adobe.com/photoshop/1.0/",
} as const;

const IPTC_AI_FIELDS = ["AISystemUsed", "AISystemVersionUsed", "AIPromptInformation", "AIPromptWriterName"];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function prefixesFor(xml: string, nsUri: string): string[] {
  const prefixes = new Set<string>();
  const re = new RegExp(`xmlns:([A-Za-z_][\\w.-]*)\\s*=\\s*["']${escapeRegExp(nsUri)}["']`, "g");
  for (const m of xml.matchAll(re)) prefixes.add(m[1]!);
  return [...prefixes];
}

interface PropertyMatch {
  start: number;
  end: number;
  value: string;
}

function findProperty(xml: string, nsUri: string, localName: string | null): PropertyMatch[] {
  const out: PropertyMatch[] = [];
  for (const prefix of prefixesFor(xml, nsUri)) {
    const name = `${escapeRegExp(prefix)}:${localName ? escapeRegExp(localName) : "[A-Za-z_][\\w.-]*"}`;
    const attr = new RegExp(`\\s(${name})\\s*=\\s*("[^"]*"|'[^']*')`, "g");
    for (const m of xml.matchAll(attr)) {
      if (isInsideTag(xml, m.index!) && !m[1]!.startsWith("xmlns")) {
        out.push({ start: m.index!, end: m.index! + m[0].length, value: m[2]!.slice(1, -1) });
      }
    }
    const selfClosing = new RegExp(`<(${name})(\\s[^>]*)?/>`, "g");
    for (const m of xml.matchAll(selfClosing)) {
      const resource = /rdf:resource\s*=\s*["']([^"']*)["']/.exec(m[2] ?? "");
      out.push({ start: m.index!, end: m.index! + m[0].length, value: resource?.[1] ?? "" });
    }
    const element = new RegExp(`<(${name})(\\s[^>]*)?>([\\s\\S]*?)</\\1\\s*>`, "g");
    for (const m of xml.matchAll(element)) {
      if (m[2]?.endsWith("/")) continue;
      out.push({ start: m.index!, end: m.index! + m[0].length, value: m[3]!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() });
    }
  }
  return dropNested(out);
}

function isInsideTag(xml: string, index: number): boolean {
  const open = xml.lastIndexOf("<", index);
  const close = xml.lastIndexOf(">", index);
  return open > close;
}

function dropNested(matches: PropertyMatch[]): PropertyMatch[] {
  const sorted = [...matches].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: PropertyMatch[] = [];
  for (const m of sorted) {
    const last = out[out.length - 1];
    if (last && m.start < last.end) continue;
    out.push(m);
  }
  return out;
}

function removeMatches(xml: string, matches: PropertyMatch[]): string {
  let out = xml;
  for (const m of [...matches].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, m.start) + out.slice(m.end);
  }
  return out;
}

interface XmpRule {
  ns: string;
  name: string | null;
  analyze(matches: PropertyMatch[], location: string): Finding | null;
  /** If set, targeted mode removes the property only when the predicate is true. */
  removeIf?: (matches: PropertyMatch[], xml: string) => boolean;
}

const RULES: XmpRule[] = [
  {
    ns: NS.iptcExt,
    name: "DigitalSourceType",
    analyze(matches, location) {
      const names = matches.map((m) => sourceTypeName(m.value));
      const generative = names.some((n) => GENERATIVE_SOURCE_TYPES.has(n));
      const possible = names.some((n) => POSSIBLY_GENERATIVE_SOURCE_TYPES.has(n));
      return {
        kind: "iptc-digital-source-type",
        severity: generative || possible ? "ai-label" : "provenance",
        generative,
        location,
        title: "IPTC DigitalSourceType",
        detail: names.map((n) => `${n} — ${SOURCE_TYPE_LABELS[n] ?? "valeur inconnue"}`).join("; "),
        removedBy: ["targeted", "all"],
      };
    },
  },
  ...IPTC_AI_FIELDS.map<XmpRule>((name) => ({
    ns: NS.iptcExt,
    name,
    analyze(matches, location) {
      return {
        kind: "iptc-ai-fields",
        severity: "ai-label",
        generative: true,
        location,
        title: `IPTC ${name}`,
        detail: matches.map((m) => m.value).join("; "),
        removedBy: ["targeted", "all"],
      };
    },
  })),
  {
    ns: NS.dcterms,
    name: "provenance",
    analyze(matches, location) {
      return {
        kind: "xmp-provenance-pointer",
        severity: "provenance",
        generative: false,
        location,
        title: "Lien vers un manifeste C2PA distant",
        detail: matches.map((m) => m.value).join("; "),
        removedBy: ["targeted", "all"],
      };
    },
  },
  {
    ns: NS.xmp,
    name: "CreatorTool",
    analyze(matches, location) {
      const value = matches.map((m) => m.value).join("; ");
      const ai = AI_TOOL_PATTERN.test(value);
      return {
        kind: "software",
        severity: ai ? "ai-label" : "info",
        generative: ai,
        location,
        title: "Logiciel créateur (xmp:CreatorTool)",
        detail: value,
        tool: value,
        removedBy: ["targeted", "all"],
      };
    },
  },
  {
    ns: NS.xmpMM,
    name: "History",
    analyze(matches, location) {
      const value = matches.map((m) => m.value).join(" ");
      const ai = AI_TOOL_PATTERN.test(value);
      return {
        kind: "xmp-edit-history",
        severity: ai ? "ai-label" : "info",
        generative: ai,
        location,
        title: "Historique d'édition (xmpMM:History)",
        detail: value.slice(0, 300),
        removedBy: ai ? ["targeted", "all"] : ["all"],
      };
    },
    removeIf: (matches) => AI_TOOL_PATTERN.test(matches.map((m) => m.value).join(" ")),
  },
  {
    ns: NS.crs,
    name: null,
    analyze(matches, location) {
      const value = matches.map((m) => m.value).join(" ");
      const ai = /genai|generative|firefly/i.test(value);
      return {
        kind: "xmp-develop-settings",
        severity: ai ? "ai-label" : "info",
        generative: ai,
        location,
        title: "Réglages de développement Camera Raw / Lightroom",
        detail: `${matches.length} réglages${ai ? ", dont une trace d'outil génératif" : ""}`,
        tool: "Adobe Camera Raw / Lightroom",
        removedBy: ai ? ["targeted", "all"] : ["all"],
      };
    },
    removeIf: (matches) => /genai|generative|firefly/i.test(matches.map((m) => m.value).join(" ")),
  },
  {
    ns: NS.photoshop,
    name: "Credit",
    analyze(matches, location) {
      const value = matches.map((m) => m.value).join("; ");
      const ai = AI_TOOL_PATTERN.test(value);
      if (!ai) return null;
      return {
        kind: "xmp-credit",
        severity: "ai-label",
        generative: true,
        location,
        title: "Crédit qui nomme un outil d'IA",
        detail: value,
        tool: value,
        removedBy: ["targeted", "all"],
      };
    },
    removeIf: (matches) => AI_TOOL_PATTERN.test(matches.map((m) => m.value).join(" ")),
  },
];

export function analyzeXmp(xml: string, location: string): Finding[] {
  const findings: Finding[] = [];
  for (const rule of RULES) {
    const matches = findProperty(xml, rule.ns, rule.name);
    if (matches.length === 0) continue;
    const finding = rule.analyze(matches, location);
    if (finding) findings.push(finding);
  }
  return findings;
}

export interface XmpCleanOptions {
  removeSoftware: boolean;
}

/** Removes the provenance and AI properties from an XMP packet. Returns the packet unchanged if nothing matches. */
export function cleanXmpTargeted(xml: string, options: XmpCleanOptions): string {
  let out = xml;
  for (const rule of RULES) {
    if (rule.ns === NS.xmp && rule.name === "CreatorTool" && !options.removeSoftware) {
      const matches = findProperty(out, rule.ns, rule.name);
      if (!AI_TOOL_PATTERN.test(matches.map((m) => m.value).join(" "))) continue;
    }
    const matches = findProperty(out, rule.ns, rule.name);
    if (matches.length === 0) continue;
    if (rule.removeIf && !rule.removeIf(matches, out)) continue;
    out = removeMatches(out, matches);
  }
  return out;
}

export const EMPTY_XMP =
  '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta><?xpacket end="w"?>';

/** Pads an XMP packet with spaces to an exact byte length, to edit a file in place. */
export function padXmpTo(xmlBytes: Uint8Array, length: number): Uint8Array | null {
  if (xmlBytes.length > length) return null;
  const out = new Uint8Array(length).fill(0x20);
  const text = new TextDecoder().decode(xmlBytes);
  const trailer = text.lastIndexOf("<?xpacket end");
  if (trailer < 0) {
    out.set(xmlBytes, 0);
    return out;
  }
  const head = new TextEncoder().encode(text.slice(0, trailer));
  const tail = new TextEncoder().encode(text.slice(trailer));
  out.set(head, 0);
  out.set(tail, length - tail.length);
  return out;
}

export function containsXmpTargets(xml: string): boolean {
  return cleanXmpTargeted(xml, { removeSoftware: true }) !== xml;
}
