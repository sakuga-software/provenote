import { indexOf, latin1 } from "./bytes";
import { GENERATIVE_SOURCE_TYPES, POSSIBLY_GENERATIVE_SOURCE_TYPES, SOURCE_TYPE_LABELS, sourceTypeName } from "./sources";
import type { Finding } from "./types";

const APPS = /^(Adobe )?(Lightroom|Photoshop|InDesign|Illustrator|Firefly|Express|Camera Raw)|^Adobe Lightroom|^(Google|OpenAI|Microsoft|Samsung|Truepic|Leica|Nikon|Sony|Canon)\b/;

const SOURCE_TYPE_IN_TEXT = new RegExp(
  `digitalsourcetype/(${Object.keys(SOURCE_TYPE_LABELS).sort((a, b) => b.length - a.length).join("|")})`,
  "g",
);

function cborTextAt(bytes: Uint8Array, at: number): string | null {
  const head = bytes[at];
  if (head === undefined || head < 0x60 || head > 0x79) return null;
  let length = head - 0x60;
  let start = at + 1;
  if (head === 0x78) {
    length = bytes[at + 1]!;
    start = at + 2;
  } else if (head === 0x79) {
    length = (bytes[at + 1]! << 8) | bytes[at + 2]!;
    start = at + 3;
  }
  if (start + length > bytes.length) return null;
  return new TextDecoder().decode(bytes.subarray(start, start + length));
}

/** Finds each CBOR text key in the store and returns the text value that follows it. */
function cborValuesAfter(bytes: Uint8Array, key: string): string[] {
  const encoded = new TextEncoder().encode(key);
  const needle = new Uint8Array(encoded.length + 1);
  needle[0] = 0x60 + encoded.length;
  needle.set(encoded, 1);
  const out: string[] = [];
  for (let i = indexOf(bytes, needle); i >= 0; i = indexOf(bytes, needle, i + 1)) {
    const at = i + needle.length;
    const value = cborTextAt(bytes, bytes[at] === 0xc0 ? at + 1 : at);
    if (value) out.push(value);
  }
  return out;
}

/**
 * Reads a C2PA manifest store with a text scan, without signature validation.
 * The scan finds the source types, actions and tools that the manifest declares.
 */
export function analyzeC2pa(store: Uint8Array, location: string): Finding {
  const text = latin1(store);
  const sourceTypes = [...new Set([...text.matchAll(SOURCE_TYPE_IN_TEXT)].map((m) => sourceTypeName(m[1]!)))];
  const actions = [...new Set(cborValuesAfter(store, "action").filter((a) => /^c2pa\./.test(a)))];
  const names = cborValuesAfter(store, "name").filter((v) => v.length < 80 && !/^(jumbf manifest|c2pa)/.test(v));
  const agents = [...new Set([...cborValuesAfter(store, "softwareAgent"), ...names.filter((n) => !APPS.test(n))])];
  const generators = [...new Set([...cborValuesAfter(store, "claim_generator"), ...names.filter((n) => APPS.test(n))])];
  const genaiHint = /uses genai|com\.adobe\.firefly|firefly/i.test(text);
  const generative = genaiHint || sourceTypes.some((s) => GENERATIVE_SOURCE_TYPES.has(s));
  const possible = sourceTypes.some((s) => POSSIBLY_GENERATIVE_SOURCE_TYPES.has(s));
  const tool = generators.length ? generators.join(", ") : agents[0];
  const removeWithGenai = /Remove Object/.test(agents.join(" ")) && /uses genai/i.test(text);
  const dates = [...new Set(cborValuesAfter(store, "when").filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d)))].sort();

  const lines: string[] = [];
  if (sourceTypes.length) lines.push(`Type de source : ${sourceTypes.map((s) => `${s} (${SOURCE_TYPE_LABELS[s] ?? "inconnu"})`).join(", ")}`);
  if (actions.length) lines.push(`Actions : ${actions.join(", ")}`);
  if (generators.length) lines.push(`Applications : ${generators.join(", ")}`);
  if (agents.length) lines.push(`Outils : ${agents.join(", ")}`);
  if (removeWithGenai) {
    lines.push(
      "Lightroom : l'outil Supprimer a servi en mode IA générative (Adobe Remove Object, « Uses GenAI »). Une zone de l'image a été recomposée par IA. Refaites cette retouche sans l'option d'IA générative, puis réexportez : le fichier n'aura plus ce marqueur.",
    );
  } else if (genaiHint) lines.push("Le manifeste nomme un outil génératif (Firefly / Uses GenAI).");
  lines.push(`Taille : ${store.length} octets. Signature non vérifiée.`);

  return {
    kind: "c2pa-manifest",
    severity: generative || possible ? "ai-label" : "provenance",
    generative,
    location,
    title: "Content Credentials (manifeste C2PA)",
    detail: lines.join("\n"),
    ...(tool ? { tool } : {}),
    removedBy: ["targeted", "all"],
    c2pa: { apps: generators, tools: agents, sourceTypes, genai: generative, removeWithGenai, dates },
  };
}
