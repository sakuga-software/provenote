import type { Block } from "./types";

type About = [title: string, about: string];

const BY_LABEL: Record<string, About> = {
  C2PA: [
    "Content Credentials (C2PA)",
    "Registre signé de l'histoire de la photo : logiciels, retouches et, s'il y en a, usage de l'IA. Instagram lit ce bloc en premier.",
  ],
  EXIF: ["Infos de prise de vue (EXIF)", "Appareil, objectif, réglages, date, orientation et nom du logiciel d'export."],
  eXIf: ["Infos de prise de vue (EXIF)", "Appareil, objectif, réglages, date, orientation et nom du logiciel d'export."],
  XMP: [
    "Métadonnées Adobe (XMP)",
    "Titre, mots-clés, copyright, réglages et historique Lightroom ou Photoshop. Ce bloc peut déclarer un usage de l'IA.",
  ],
  "XMP étendu": ["Suite du XMP", "La suite du bloc XMP quand il est trop long. Contient souvent les réglages Lightroom."],
  IPTC: ["Légende et droits (IPTC)", "Légende, auteur et copyright, dans l'ancien format IPTC que Photoshop et Lightroom écrivent encore."],
  ICC: ["Profil de couleur", "Dit comment afficher les couleurs (sRGB, Display P3). Toujours gardé : sans lui, les couleurs changent."],
  iCCP: ["Profil de couleur", "Dit comment afficher les couleurs. Toujours gardé : sans lui, les couleurs changent."],
  ICCP: ["Profil de couleur", "Dit comment afficher les couleurs. Toujours gardé : sans lui, les couleurs changent."],
  MPF: ["Images jointes", "Index des images jointes au JPEG, par exemple une carte de gain HDR. Gardé."],
  JFIF: ["En-tête JPEG", "Petit en-tête standard du JPEG. Gardé."],
  Adobe: ["Codage des couleurs", "Indique comment les couleurs sont codées. Gardé."],
  COM: ["Commentaire", "Texte libre dans le fichier."],
  APP: ["Bloc d'un logiciel", "Données propres à un logiciel ou à un appareil."],
  Tables: ["Tables de compression", "Paramètres pour décoder le JPEG. Elles font partie de l'image : provenote n'y touche pas."],
  "Données image": [
    "Pixels de la photo",
    "L'image elle-même. provenote n'y touche jamais : l'empreinte avant et après le nettoyage le prouve.",
  ],
  SOI: ["Début du fichier", "Deux octets qui annoncent un JPEG."],
  IHDR: ["En-tête PNG", "Taille et type de l'image. Gardé."],
  IEND: ["Fin du fichier", "Marque la fin du PNG."],
  tEXt: ["Texte PNG", "Texte libre. Les générateurs d'images y écrivent souvent leurs paramètres."],
  iTXt: ["Texte PNG", "Texte libre ou XMP. Les générateurs d'images y écrivent souvent leurs paramètres."],
  zTXt: ["Texte PNG compressé", "Texte libre compressé."],
  tIME: ["Date de modification", "Date du dernier enregistrement."],
  RIFF: ["En-tête WebP", "Début du fichier WebP. Gardé."],
  VP8X: ["Options WebP", "Indique les blocs présents dans le fichier. provenote le met à jour."],
};

export function describe(block: Block): About {
  const known = BY_LABEL[block.label];
  if (known) return known;
  if (block.role === "image") return BY_LABEL["Données image"]!;
  if (block.role === "metadata") return ["Métadonnées", "Informations ajoutées à l'image par un logiciel."];
  return ["Structure du fichier", "Partie technique du format. Gardée."];
}
