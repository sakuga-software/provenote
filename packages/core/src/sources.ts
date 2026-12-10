export const DIGITAL_SOURCE_TYPE_BASE = "http://cv.iptc.org/newscodes/digitalsourcetype/";

export const GENERATIVE_SOURCE_TYPES = new Set([
  "trainedAlgorithmicMedia",
  "compositeWithTrainedAlgorithmicMedia",
  "compositeSynthetic",
]);

export const POSSIBLY_GENERATIVE_SOURCE_TYPES = new Set(["composite", "virtualRecording"]);

export const SOURCE_TYPE_LABELS: Record<string, string> = {
  trainedAlgorithmicMedia: "Créé par IA générative",
  compositeWithTrainedAlgorithmicMedia: "Modifié avec de l'IA générative",
  compositeSynthetic: "Composite avec un élément d'IA générative",
  composite: "Composite (IA possible)",
  virtualRecording: "Enregistrement virtuel (IA possible)",
  digitalCapture: "Capture numérique",
  computationalCapture: "Capture computationnelle (smartphone)",
  negativeFilm: "Négatif argentique numérisé",
  positiveFilm: "Diapositive numérisée",
  print: "Tirage numérisé",
  screenCapture: "Capture d'écran",
  compositeCapture: "Composite de captures",
  humanEdits: "Retouches humaines",
  algorithmicallyEnhanced: "Amélioré par algorithme (débruitage, netteté)",
  digitalCreation: "Création numérique",
  dataDrivenMedia: "Média issu de données",
  algorithmicMedia: "Média algorithmique (sans entraînement)",
  minorHumanEdits: "Retouches humaines mineures (terme retiré)",
  softwareImage: "Image logicielle (terme retiré)",
  digitalArt: "Art numérique (terme retiré)",
};

export function sourceTypeName(uriOrName: string): string {
  return uriOrName.startsWith(DIGITAL_SOURCE_TYPE_BASE)
    ? uriOrName.slice(DIGITAL_SOURCE_TYPE_BASE.length)
    : uriOrName;
}

export const AI_TOOL_PATTERN =
  /firefly|generative|genai|uses genai|dall[-·.]?e|midjourney|stable[ _-]?diffusion|sdxl|comfyui|automatic1111|novelai|imagen|gemini|chatgpt|openai|image ?playground|clean ?up|magic (editor|eraser)|made with google ai|leonardo\.ai|ideogram|flux\.?1|remove object/i;
