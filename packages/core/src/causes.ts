import { GENERATIVE_SOURCE_TYPES, POSSIBLY_GENERATIVE_SOURCE_TYPES, SOURCE_TYPE_LABELS } from "./sources";
import type { Cause, CauseLevel, Finding } from "./types";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function frenchDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return `${day} ${MONTHS[month! - 1]} ${year}`;
}

const LEVEL_ORDER: Record<CauseLevel, number> = { generative: 0, label: 1, provenance: 2 };

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function shortApp(app: string): string {
  return app.replace(/^Adobe /, "");
}

function c2paCause(f: Finding, index: number): Cause {
  const facts = f.c2pa!;
  const apps = facts.apps.map(shortApp);
  const editor = facts.removeWithGenai ? apps.find((a) => /Lightroom|Camera Raw/.test(a)) : undefined;
  const evidence: string[] = [];
  if (facts.dates.length) evidence.push(`Retouche du ${frenchDate(facts.dates[0]!)}`);
  if (editor) {
    evidence.push(`Écrit par ${editor}`);
    const others = apps.filter((a) => a !== editor);
    if (others.length) evidence.push(`Recopié par ${others.join(", ")} à l'export`);
  } else if (apps.length) evidence.push(`Logiciels : ${apps.join(", ")}`);
  const sources = facts.sourceTypes.filter((s) => SOURCE_TYPE_LABELS[s]).map((s) => lowerFirst(SOURCE_TYPE_LABELS[s]!));
  if (sources.length) evidence.push(`Déclaration : « ${sources.join(", ")} »`);

  if (facts.removeWithGenai) {
    return {
      id: "lightroom-remove-genai",
      level: "generative",
      short: "Outil Supprimer de Lightroom, avec IA",
      title: "L'outil Supprimer de Lightroom a utilisé l'IA générative",
      explanation:
        "Une petite zone de la photo a été recomposée par l'IA d'Adobe, par exemple pour effacer un objet ou une poussière. Lightroom l'écrit dans les Content Credentials du fichier, et Instagram lit cette mention.",
      fix: "Dans Lightroom, refaites cette retouche sans l'option d'IA générative, puis réexportez. Le nouveau fichier n'aura plus la mention.",
      evidence,
      findings: [index],
    };
  }
  if (facts.genai) {
    const created = facts.sourceTypes.includes("trainedAlgorithmicMedia") && !facts.sourceTypes.some((s) => s.startsWith("composite"));
    const tools = [...new Set([...facts.tools, ...apps])].join(", ");
    return {
      id: created ? "c2pa-ai-created" : "c2pa-ai-edited",
      level: "generative",
      short: created ? "Image créée par une IA" : "Retouche par IA générative",
      title: created ? "Le fichier déclare une image créée par une IA" : "Le fichier déclare une retouche par IA générative",
      explanation: created
        ? `Les Content Credentials disent que l'image vient d'un générateur${tools ? ` (${tools})` : ""}. Instagram lit cette mention.`
        : `Un outil d'IA générative${tools ? ` (${tools})` : ""} a modifié une partie de l'image, et les Content Credentials le disent. Instagram lit cette mention.`,
      ...(created ? {} : { fix: "Refaites cette retouche sans outil génératif, puis réexportez." }),
      evidence,
      findings: [index],
    };
  }
  if (facts.sourceTypes.some((s) => POSSIBLY_GENERATIVE_SOURCE_TYPES.has(s))) {
    return {
      id: "c2pa-composite",
      level: "label",
      short: "Montage déclaré",
      title: "Le fichier déclare un montage",
      explanation: "Les Content Credentials décrivent un montage de plusieurs images. Certaines plateformes le traitent comme un usage possible de l'IA.",
      evidence,
      findings: [index],
    };
  }
  return {
    id: "c2pa-provenance",
    level: "provenance",
    short: "Content Credentials, sans IA",
    title: "Content Credentials sans mention d'IA",
    explanation:
      "Un registre signé des logiciels et des retouches, sans usage d'IA déclaré. Il ne devrait pas déclencher l'étiquette, mais il dit avec quoi la photo a été retouchée.",
    evidence,
    findings: [index],
  };
}

function sourceTypeCause(f: Finding, index: number): Cause {
  const names = f.detail.split("; ").map((d) => d.split(" — ")[0]!);
  const generative = names.some((n) => GENERATIVE_SOURCE_TYPES.has(n));
  const possible = names.some((n) => POSSIBLY_GENERATIVE_SOURCE_TYPES.has(n));
  const labels = names.map((n) => SOURCE_TYPE_LABELS[n] ?? n);
  return {
    id: generative ? "iptc-source-generative" : possible ? "iptc-source-composite" : "iptc-source-other",
    level: generative ? "generative" : possible ? "label" : "provenance",
    short: generative ? "Déclaration IPTC : IA générative" : possible ? "Déclaration IPTC : montage" : "Déclaration IPTC de la source",
    title: generative ? "Les métadonnées déclarent une image faite ou retouchée par IA" : "Les métadonnées déclarent la source de l'image",
    explanation: `Le champ IPTC « type de source numérique » vaut : ${labels.map(lowerFirst).join(", ")}. Meta lit ce champ pour poser l'étiquette.`,
    ...(generative ? { fix: "Ce champ vient en général d'une retouche par IA. Refaites-la sans IA, ou retirez la déclaration." } : {}),
    evidence: [],
    findings: [index],
  };
}

function simpleCause(f: Finding, index: number): Cause | null {
  switch (f.kind) {
    case "iptc-ai-fields":
      return {
        id: "iptc-ai-system",
        level: "generative",
        short: "Nom d'un système d'IA",
        title: "Les métadonnées nomment un système d'IA ou une invite",
        explanation: "Des champs IPTC prévus pour l'IA sont remplis (système utilisé, invite, auteur de l'invite).",
        evidence: f.detail ? [f.detail.slice(0, 120)] : [],
        findings: [index],
      };
    case "ai-generator-text":
      return {
        id: "generator-parameters",
        level: "generative",
        short: "Paramètres d'un générateur",
        title: "L'image contient les paramètres d'un générateur d'images",
        explanation: "Un générateur (Stable Diffusion, Midjourney…) a écrit son invite, son modèle ou ses réglages dans le fichier. L'image est une création IA.",
        evidence: [],
        findings: [index],
      };
    case "xmp-develop-settings":
      return {
        id: "lightroom-settings-genai",
        level: "generative",
        short: "Réglages Lightroom avec IA",
        title: "Les réglages Lightroom enregistrés mentionnent l'IA générative",
        explanation: "Le fichier garde les réglages de développement de Lightroom ou Camera Raw, et ils citent un outil génératif.",
        fix: "Dans Lightroom, refaites la retouche sans l'option d'IA générative, puis réexportez.",
        evidence: [],
        findings: [index],
      };
    case "xmp-edit-history":
    case "xmp-credit":
      return {
        id: "xmp-names-ai",
        level: "label",
        short: "Historique qui nomme une IA",
        title: "L'historique ou le crédit nomme un outil d'IA",
        explanation: "Le fichier garde le nom d'un outil d'IA dans son historique ou son crédit. Une plateforme peut le lire.",
        evidence: f.tool ? [f.tool] : [],
        findings: [index],
      };
    case "xmp-provenance-pointer":
      return {
        id: "c2pa-remote",
        level: "provenance",
        short: "Lien vers des Content Credentials",
        title: "Le fichier pointe vers des Content Credentials en ligne",
        explanation: "Le registre des retouches n'est pas dans le fichier mais sur un serveur. Une plateforme peut le consulter.",
        evidence: [],
        findings: [index],
      };
    case "software":
      if (!f.removedBy.includes("targeted")) return null;
      return {
        id: "software-name",
        level: "provenance",
        short: "Nom du logiciel d'export",
        title: "Le nom du logiciel d'export",
        explanation: "Un seul témoignage associe ce champ à l'étiquette d'Instagram, sans confirmation. Vous avez choisi de l'effacer.",
        evidence: f.tool ? [f.tool] : [],
        findings: [index],
      };
    default:
      return null;
  }
}

/** Turns findings into causes, in plain words. Two findings with the same cause become one cause. */
export function causesOf(findings: Finding[]): Cause[] {
  const byId = new Map<string, Cause>();
  findings.forEach((f, index) => {
    const cause =
      f.kind === "c2pa-manifest" && f.c2pa
        ? c2paCause(f, index)
        : f.kind === "iptc-digital-source-type"
          ? sourceTypeCause(f, index)
          : simpleCause(f, index);
    if (!cause) return;
    const known = byId.get(cause.id);
    if (known) {
      known.findings.push(index);
      for (const e of cause.evidence) if (!known.evidence.includes(e)) known.evidence.push(e);
    } else byId.set(cause.id, cause);
  });
  const causes = [...byId.values()];
  const lightroom = byId.get("lightroom-remove-genai");
  const settings = byId.get("lightroom-settings-genai");
  if (lightroom && settings) {
    lightroom.findings.push(...settings.findings);
    causes.splice(causes.indexOf(settings), 1);
  }
  return causes.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}
