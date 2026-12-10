import { latin1 } from "./bytes";
import { GENERATIVE_SOURCE_TYPES, POSSIBLY_GENERATIVE_SOURCE_TYPES, SOURCE_TYPE_LABELS, sourceTypeName } from "./sources";
import type { Finding } from "./types";

function printableStrings(text: string): string[] {
  return text.match(/[\x20-\x7e]{3,}/g) ?? [];
}

function valueAfter(strings: string[], key: string): string[] {
  const out: string[] = [];
  strings.forEach((s, i) => {
    if (s.endsWith(key) && strings[i + 1]) out.push(strings[i + 1]!.replace(/^[^\w(]+/, ""));
  });
  return out;
}

/**
 * Reads a C2PA manifest store with a text scan, without signature validation.
 * The scan finds the source types, actions and tools that the manifest declares.
 */
export function analyzeC2pa(store: Uint8Array, location: string): Finding {
  const text = latin1(store);
  const strings = printableStrings(text);
  const sourceTypes = [...new Set([...text.matchAll(/digitalsourcetype\/([A-Za-z]+)/g)].map((m) => sourceTypeName(m[1]!)))];
  const actions = [...new Set([...text.matchAll(/c2pa\.(created|opened|edited|placed|drawing|color_adjustments|cropped|filtered|resized|converted|published|transcoded|removed|repackaged|unknown)/g)].map((m) => m[0]))];
  const agents = [...new Set(valueAfter(strings, "name").filter((v) => /[a-z]/i.test(v) && v.length < 80))];
  const generators = [...new Set([...valueAfter(strings, "claim_generator"), ...strings.filter((s) => /^(Adobe|Google|OpenAI|Microsoft|Samsung|Truepic|Leica|Nikon|Sony|Canon)\b/.test(s))])];
  const genaiHint = /uses genai|com\.adobe\.firefly|firefly/i.test(text);
  const generative = genaiHint || sourceTypes.some((s) => GENERATIVE_SOURCE_TYPES.has(s));
  const possible = sourceTypes.some((s) => POSSIBLY_GENERATIVE_SOURCE_TYPES.has(s));
  const tool = [...generators, ...agents].find((s) => s.length > 2);

  const lines: string[] = [];
  if (sourceTypes.length) lines.push(`Type de source : ${sourceTypes.map((s) => `${s} (${SOURCE_TYPE_LABELS[s] ?? "inconnu"})`).join(", ")}`);
  if (actions.length) lines.push(`Actions : ${actions.join(", ")}`);
  if (genaiHint) lines.push("Le manifeste nomme un outil génératif (Firefly / Uses GenAI).");
  lines.push(`Taille : ${store.length} octets. Signature non vérifiée.`);

  return {
    kind: "c2pa-manifest",
    severity: generative || possible || sourceTypes.length > 0 ? "ai-label" : "provenance",
    generative,
    location,
    title: "Content Credentials (manifeste C2PA)",
    detail: lines.join("\n"),
    ...(tool ? { tool } : {}),
    removedBy: ["targeted", "all"],
  };
}
