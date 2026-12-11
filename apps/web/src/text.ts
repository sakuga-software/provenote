import type { CauseLevel, Finding, FindingKind, Severity, Verdict } from "@provenote/core";

export type Tone = "danger" | "warn" | "ok" | "info";

const NBSP = " ";

/**
 * Applies the French rules for non-breaking spaces:
 * - before `:`, `;`, `?`, `!` and `»`, and after `«`;
 * - between a number and its unit (o, Ko, Mo, %, mm).
 */
export function nb(text: string): string {
  return text
    .replace(/ ([:;?!»])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/(\d) (o|Ko|Mo|Go|%|mm)(?![\p{L}])/gu, `$1${NBSP}$2`);
}

export const plural = (n: number, one: string, many: string) => `${n}${NBSP}${n > 1 ? many : one}`;

export const VERDICT: Record<Verdict, { label: string; tone: "ok" | "warn" | "danger" }> = {
  clean: { label: "Prête à publier", tone: "ok" },
  provenance: { label: "Historique visible", tone: "warn" },
  "ai-label": { label: "Étiquette possible", tone: "danger" },
  generative: { label: "Info IA", tone: "danger" },
};

export const MODE_LABEL = { targeted: "Mention IA seulement", all: "Toutes les métadonnées" } as const;

export const MODE_TEXT = {
  targeted: "Retire les mentions d'IA et l'historique de retouche. Garde le copyright, l'auteur, les réglages de l'appareil et les couleurs.",
  all: "Retire toutes les métadonnées, sauf le profil de couleur et l'orientation.",
} as const;

export const LEVEL: Record<CauseLevel, { label: string; tone: "danger" | "warn" }> = {
  generative: { label: "Étiquette sur Instagram", tone: "danger" },
  label: { label: "Étiquette possible", tone: "danger" },
  provenance: { label: "Historique visible", tone: "warn" },
};

export const EFFECT: Record<Severity, { label: string; tone: Tone }> = {
  "ai-label": { label: "déclenche l'étiquette", tone: "danger" },
  provenance: { label: "historique visible", tone: "warn" },
  info: { label: "sans effet sur l'étiquette", tone: "ok" },
};

export const EXPLAIN: Record<FindingKind, string> = {
  "c2pa-manifest": "Un registre signé des retouches (Content Credentials). Meta et d'autres plateformes le lisent pour étiqueter.",
  "iptc-digital-source-type": "Déclare comment l'image a été produite. Meta lit ce champ.",
  "iptc-ai-fields": "Champs IPTC qui nomment un système d'IA ou une invite.",
  "xmp-provenance-pointer": "Pointe vers un manifeste C2PA stocké en ligne.",
  "xmp-edit-history": "Liste chaque enregistrement et le logiciel utilisé.",
  "xmp-develop-settings": "Réglages de développement Lightroom / Camera Raw, inutiles après l'export.",
  "xmp-credit": "Un crédit qui nomme un outil d'IA.",
  software: "Nom du logiciel d'export. Un cas signalé l'associe à l'étiquette IA ; ce n'est pas confirmé.",
  "ai-generator-text": "Paramètres d'un générateur d'images : invite, modèle, graine.",
  exif: "Réglages de prise de vue : appareil, objectif, exposition, date.",
  xmp: "Métadonnées descriptives : titre, mots-clés, droits, réglages.",
  "iptc-iim": "Légende, auteur et droits au format IPTC ancien.",
  comment: "Commentaire texte libre.",
  "other-metadata": "Autre bloc de métadonnées.",
};

export function fate(f: Finding, mode: "targeted" | "all"): string {
  return f.removedBy.includes(mode) ? "Retiré" : "Gardé";
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}${NBSP}o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}${NBSP}Ko`;
  return `${(bytes / 1024 / 1024).toFixed(2).replace(".", ",")}${NBSP}Mo`;
}

export const FORMAT_LABEL = { jpeg: "JPEG", png: "PNG", webp: "WebP", heif: "HEIC" } as const;
