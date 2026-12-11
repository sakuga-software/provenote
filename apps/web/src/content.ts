/**
 * Text of the home page. vite.config.ts also writes it into index.html, so that the page has
 * content before the script runs. Keep this file free of JSX and of browser APIs.
 */

import { nb } from "./text";

export const SOURCE_URL = "https://github.com/sakuga-software/provenote";
export const MAC_URL = "https://github.com/sakuga-software/provenote/releases/latest";

export const HERO = {
  title: nb("Votre photo est vraie. Pourquoi Instagram écrit « Info IA » ?"),
  lead: nb("Déposez vos photos : provenote lit les métadonnées de vos fichiers, vous dit pourquoi l'étiquette apparaît, et écrit une copie sans elle. L'image reste la même, au pixel près."),
};

const causes = [
  {
    title: "L'outil Supprimer de Lightroom, en mode IA générative",
    text: "Le cas le plus courant. Même pour une poussière, Lightroom écrit « modifié avec l'IA générative ».",
    fix: "refaites la retouche sans l'option IA générative, puis réexportez. Le nouveau fichier n'aura rien à retirer.",
  },
  {
    title: "Remplissage génératif de Photoshop (Firefly)",
    text: "Une zone de l'image a été créée par l'IA, et le fichier le déclare.",
    fix: "ici la mention dit vrai. Gardez-la, ou refaites la retouche autrement.",
  },
  {
    title: "Un logiciel qui recopie la mention",
    text: "InDesign ou un autre outil reprend l'image et recopie les Content Credentials dans son export.",
    fix: "corrigez le fichier source, puis réexportez.",
  },
  {
    title: "Les paramètres d'un générateur",
    text: "Stable Diffusion, ComfyUI ou NovelAI écrivent leur invite dans le fichier.",
    fix: "l'image est générée. provenote vous le dit et demande une confirmation avant de nettoyer.",
  },
  {
    title: "Le nom du logiciel d'export",
    text: "Des utilisateurs relient l'étiquette au seul champ EXIF « Software ». Ce lien n'est pas confirmé.",
    fix: "cochez l'option pour l'effacer aussi. Elle est désactivée par défaut.",
  },
];

const faq = [
  {
    q: "Mes photos sont-elles envoyées quelque part ?",
    a: "Non. La page lit et écrit les fichiers sur votre ordinateur. Elle n'a pas le droit de se connecter à Internet : vous pouvez l'utiliser en mode avion.",
  },
  {
    q: "Mon post est déjà publié. Que faire ?",
    a: "Nettoyer le fichier ne change pas un post déjà en ligne. Gardez la légende, supprimez le post, puis publiez la copie nettoyée.",
  },
  {
    q: "Instagram affiche « AI signals found » avant la publication. Pourquoi ?",
    a: "Depuis le 2 décembre 2026, Instagram lit le fichier avant la publication. S'il trouve une mention d'IA (C2PA ou IPTC), il affiche cet avis. Une copie nettoyée par provenote n'a plus ces mentions.",
  },
  {
    q: "La qualité de la photo change-t-elle ?",
    a: "Non. provenote ne décode pas l'image et ne la réencode pas. Il compare l'empreinte des pixels avant et après pour le prouver.",
  },
  {
    q: "Et les filigranes invisibles ?",
    a: "provenote ne touche pas aux pixels. Il ne retire donc pas les filigranes invisibles inscrits dans l'image, comme SynthID ou TrustMark.",
  },
  {
    q: "Instagram ne mettra plus jamais l'étiquette ?",
    a: "Pas forcément. Une plateforme peut aussi analyser l'image elle-même ou lire un filigrane invisible. provenote retire ce que le fichier déclare.",
  },
  {
    q: "Une image vraiment générée par IA garde-t-elle son étiquette ?",
    a: "Elle le doit. provenote corrige une mention fausse sur une photo réelle. Si le fichier déclare une vraie création par IA, provenote le dit et vous demande de confirmer. Le dire reste votre choix et votre responsabilité.",
  },
  {
    q: "Combien ça coûte ?",
    a: "Rien. provenote est open source, sous licence MIT. Une app Mac fait la même chose hors du navigateur.",
  },
];

export const CAUSES = causes.map((c) => ({ title: nb(c.title), text: nb(c.text), fix: nb(c.fix) }));
export const FAQ = faq.map(({ q, a }) => ({ q: nb(q), a: nb(a) }));
