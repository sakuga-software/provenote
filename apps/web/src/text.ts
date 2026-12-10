import type { Finding, FindingKind, Severity, Verdict } from "@provenote/core";

export const VERDICT: Record<Verdict, { label: string; tone: "ok" | "warn" | "danger" }> = {
  clean: { label: "Aucune trace IA", tone: "ok" },
  provenance: { label: "Traces de provenance", tone: "warn" },
  "ai-label": { label: "Signal d'étiquette IA", tone: "danger" },
  generative: { label: "Marqueur IA génératif", tone: "danger" },
};

export const EFFECT: Record<Severity, { label: string; tone: "danger" | "warn" | "info" }> = {
  "ai-label": { label: "Déclenche l'étiquette IA", tone: "danger" },
  provenance: { label: "Provenance", tone: "warn" },
  info: { label: "Informatif", tone: "info" },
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
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(2).replace(".", ",")} Mo`;
}

export const FORMAT_LABEL = { jpeg: "JPEG", png: "PNG", webp: "WebP", heif: "HEIC" } as const;
