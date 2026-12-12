<img src="design/icon.svg" width="112" alt="" align="right">

# provenote

**Vos vraies photos sont étiquetées « Info IA » sur Instagram ? provenote vous dit pourquoi, en clair, et écrit des copies sans cette mention. Les pixels restent identiques à l'octet près.**

Gratuit, open source (MIT), 100 % local. Une app web sur **[provenote.fr](https://provenote.fr)** et une app macOS native, sur un même moteur.

[![Dernière version](https://img.shields.io/github/v/release/sakuga-software/provenote?label=t%C3%A9l%C3%A9charger)](https://github.com/sakuga-software/provenote/releases/latest)
[![CI](https://github.com/sakuga-software/provenote/actions/workflows/ci.yml/badge.svg)](https://github.com/sakuga-software/provenote/actions/workflows/ci.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

![provenote.fr : dépôt de 8 photos, causes en clair, nettoyage du lot en un clic, copies prêtes à publier](docs/demo.gif)

<sub>Démo de l'app web sur 8 photos Unsplash. Les mentions d'IA ont été ajoutées pour la démo : voir [Crédits](#crédits).</sub>

## En trois étapes

1. **Comprendre.** Déposez vos photos ou un dossier, avec une barre de progression par fichier. provenote les regroupe par cause, avec des phrases simples : « L'outil Supprimer de Lightroom a utilisé l'IA générative », sur quelles photos, quand, avec quel logiciel, et **la vraie solution** pour que l'export suivant n'ait plus la mention.
2. **Nettoyer le lot.** Un bouton, une seule confirmation pour tout le lot. Les copies vont dans un dossier `provenote` à côté des photos (ou le dossier de votre choix). Les originaux ne changent jamais.
3. **Vérifier.** Pour chaque copie, provenote compare l'empreinte SHA-256 des pixels avant et après : elles sont identiques, il n'y a aucune recompression. Le copyright et l'auteur restent dans la copie.

La carte du fichier montre chaque partie du fichier. Cliquez sur une partie pour savoir ce qu'elle contient et ce que la copie en garde.

![App macOS : vue d'ensemble groupée par cause](docs/macos.png)

## Pourquoi Instagram étiquette des photos réelles

Meta lit les informations « IA » des standards **C2PA** (Content Credentials) et **IPTC** ([annonce Meta, 2024](https://about.fb.com/news/2024/02/labeling-ai-generated-images-on-facebook-instagram-and-threads/)). La valeur qui déclenche l'étiquette est en général `compositeWithTrainedAlgorithmicMedia` : « modifié avec de l'IA générative ».

**Le cas le plus courant : l'outil Supprimer de Lightroom.** S'il sert en mode IA générative, même pour effacer une poussière, Lightroom Classic écrit dans les Content Credentials de l'export l'outil `Adobe Remove Object`, la mention « Uses GenAI » et `compositeWithTrainedAlgorithmicMedia`. Un logiciel qui reprend l'image, comme InDesign, peut recopier cette mention dans son propre export. La photo est réelle, mais une petite zone a bien été recomposée par IA.

**La meilleure correction se fait à la source** : refaites cette retouche sans l'option d'IA générative, puis réexportez. Le fichier n'aura aucune mention à retirer. provenote reconnaît ce cas et donne ce conseil.

Ce que d'autres rapportent, sans que nous l'ayons vérifié :

- Lightroom ajouterait cette mention dès qu'un outil génératif a servi, même si l'option « Content Credentials » est désactivée à l'export ([forum Adobe](https://community.adobe.com/questions-680/c2pa-ai-metadata-persisting-despite-content-credentials-being-disabled-1652317), [autre fil](https://community.adobe.com/questions-675/lrc-now-adding-ai-content-credentials-automatically-on-export-1639701)) ;
- un utilisateur associe l'étiquette au seul champ EXIF `Software` ([forum Adobe](https://community.adobe.com/questions-680/exif-software-tag-and-ai-marker-1633622)). provenote propose donc d'effacer aussi ce champ. L'option est désactivée par défaut.

## Installer

### macOS (14 Sonoma ou plus récent, Intel ou Apple Silicon)

1. Téléchargez `Provenote-x.y.z.dmg` dans la [dernière version](https://github.com/sakuga-software/provenote/releases/latest), ouvrez-le et glissez Provenote dans Applications.
2. Ouvrez-le une fois : macOS refuse, car l'app n'est pas encore signée par un compte développeur Apple.
3. Allez dans **Réglages Système → Confidentialité et sécurité**, descendez et cliquez **« Ouvrir quand même »**.

Ensuite, glissez des photos ou un dossier dans la fenêtre, ou faites « Ouvrir avec › Provenote » dans le Finder. Le dossier des copies se règle dans la barre du bas ou dans les Réglages (⌘,).

### Web

Ouvrez **[provenote.fr](https://provenote.fr)** et déposez vos photos. Rien à installer, et les photos ne quittent pas le navigateur.

L'app web propose « Tout télécharger (.zip) », et sous Chrome ou Edge « Enregistrer dans un dossier… ». Elle lit les gros fichiers d'appareil photo : pour un fichier de plus de 1,5 Mo, la page affiche une miniature légère au lieu de l'image entière.

Pour la lancer chez vous :

```sh
pnpm install
pnpm --filter @provenote/web dev
```

## Ce que provenote cherche

| Où | Quoi |
| --- | --- |
| Content Credentials (C2PA) | Manifeste signé, dans tous ses emplacements : APP11/JUMBF du JPEG, bloc `caBX` du PNG, bloc `C2PA` du WebP, boîte `uuid` du HEIC. provenote lit les logiciels, les outils, les dates et le type de source. |
| IPTC | `DigitalSourceType` (`trainedAlgorithmicMedia`, `compositeWithTrainedAlgorithmicMedia`…) et les champs IPTC 2025 sur l'IA (système, version, invite). |
| XMP | Lien `dcterms:provenance` vers un manifeste en ligne, historique, crédit et réglages Lightroom qui citent un outil génératif. |
| Générateurs | Paramètres de Stable Diffusion, ComfyUI, NovelAI… dans les textes PNG, l'EXIF ou les commentaires. |
| Logiciel d'export | EXIF `Software`, `xmp:CreatorTool` (optionnel). |

Deux modes de nettoyage :

- **Mention IA seulement** (par défaut) retire les mentions d'IA et l'historique de retouche. Il garde le copyright, l'auteur, l'EXIF de l'appareil, le profil de couleur et l'orientation.
- **Toutes les métadonnées** retire toutes les métadonnées, sauf le profil de couleur et l'orientation.

Formats : JPEG, PNG, WebP, HEIC/HEIF.

## Limites

- **provenote retire la mention, pas la retouche.** Si un fichier déclare une vraie retouche ou création générative, provenote le dit clairement et demande une confirmation avant de nettoyer. Dire qu'une image est générée reste votre responsabilité.
- **Les filigranes invisibles restent** : ils sont inscrits dans les pixels (SynthID de Google, TrustMark d'Adobe, Stable Signature de Meta). provenote n'essaie pas de les retirer.
- **La disparition de l'étiquette n'est pas garantie** : une plateforme peut aussi analyser l'image elle-même.
- provenote ne vérifie pas les signatures C2PA : il les détecte et les retire.

## Confidentialité

Rien ne quitte votre ordinateur. L'app macOS n'a aucun code réseau. L'app web fonctionne dans le navigateur, et sa politique de sécurité (`connect-src 'none'`) lui interdit tout envoi réseau. Testez en mode avion.

## Développer

```
packages/core   Moteur TypeScript sans dépendance : analyse, causes en clair, réécriture octet par octet.
apps/web        Vite + React, HeroUI et Uppy. Le moteur et les miniatures tournent dans des Web Workers.
apps/macos      SwiftUI. Le même moteur tourne dans JavaScriptCore, fourni par macOS.
```

```sh
pnpm install
pnpm test                          # exiftool, c2patool et sips servent d'oracles s'ils sont installés
pnpm build
apps/macos/scripts/build-app.sh    # apps/macos/build/Provenote.app
apps/macos/scripts/build-dmg.sh    # apps/macos/build/Provenote-x.y.z.dmg
```

Le moteur ne décode jamais l'image. Il réécrit seulement les blocs de métadonnées :

- JPEG, PNG, WebP : il reconstruit la liste des segments ou des blocs, recalcule les CRC du PNG et les drapeaux `VP8X` du WebP ;
- HEIC : les emplacements des éléments sont des positions absolues dans le fichier, donc provenote écrit **en place**, à taille constante. Le manifeste C2PA devient une boîte `free` remplie de zéros, le XMP est complété par des espaces.

`scripts/make-fixtures.sh` régénère les images de test. `scripts/make-demo.sh` régénère les photos de la démo.

L'app web est déployée sur provenote.fr par Dokploy à chaque push sur `main` (image nginx, `apps/web/Dockerfile`). Les pages légales sont des pages HTML statiques dans `apps/web`. `pnpm --filter @provenote/web licences` régénère la liste des licences.

Vous avez un fichier étiqueté par une plateforme ? Ouvrez une [issue](https://github.com/sakuga-software/provenote/issues) avec l'audit (pas besoin de l'image). Les exports réels sont les meilleurs cas de test.

## Crédits

Photos de la démo, sous [licence Unsplash](https://unsplash.com/license) : Roksolana Zasiadko, Roberto Nickson, Alexander Shustov, Lechon Kirb, Sunset Girl, Benjamin Combs, Jennifer Trovato. Les Content Credentials de la démo sont fictives : `scripts/make-demo.sh` les signe avec le certificat de test de `c2patool`.

La page d'accueil de l'app web montre la photo de Roberto Nickson (Unsplash) de cette démo. Les licences de toutes les dépendances sont sur [provenote.fr/licences](https://provenote.fr/licences).

Icônes de l'app web : [Solar](https://github.com/480-Design/Solar-Icon-Set) de 480 Design, licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Les images de test `adobe-*` viennent de [c2pa-org/public-testfiles](https://github.com/c2pa-org/public-testfiles) (CC BY-SA 4.0).

## Licence

MIT. Éditeur : Sakuga Software, voir les [mentions légales](https://provenote.fr/mentions-legales).
