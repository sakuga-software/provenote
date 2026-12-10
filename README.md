# provenote

**Vos photos sont étiquetées « IA » sur Instagram alors qu'elles n'en contiennent pas ? provenote montre pourquoi, et peut retirer la cause d'une copie sans toucher un seul pixel.**

Gratuit, open source (MIT), 100 % local. Une app web et une app macOS native, sur un même moteur.

![Audit dans l'app web](docs/web-audit.png)

![App macOS](docs/macos.png)

## Ce que fait provenote

1. **Audit.** Il lit les métadonnées d'une image et liste ce qu'il trouve, avec l'emplacement exact dans le fichier, le logiciel qui l'a écrit et l'effet connu sur les plateformes :
   - Content Credentials (manifeste **C2PA**), dans tous ses emplacements : segments APP11/JUMBF du JPEG, bloc `caBX` du PNG, bloc `C2PA` du WebP, boîte `uuid` du HEIC ;
   - **IPTC `DigitalSourceType`** (`trainedAlgorithmicMedia`, `compositeWithTrainedAlgorithmicMedia`…) et les champs IPTC 2025 sur l'IA ;
   - lien `dcterms:provenance` vers un manifeste distant, historique XMP, réglages Lightroom qui citent un outil génératif ;
   - paramètres de générateurs (Stable Diffusion `parameters`, ComfyUI `prompt` / `workflow`…) ;
   - nom du logiciel d'export (EXIF `Software`, `xmp:CreatorTool`).
2. **Nettoyage sans perte**, toujours sur une copie :
   - **Ciblé** (par défaut) retire seulement les marqueurs de provenance et d'IA. Il garde le profil ICC, l'orientation, le copyright, l'auteur et l'EXIF de l'appareil.
   - **Tout supprimer** retire toutes les métadonnées, sauf le profil ICC et l'orientation.
3. **Preuve.** provenote calcule l'empreinte SHA-256 des données image avant et après. Elles sont identiques : aucune recompression.

Formats : JPEG, PNG, WebP, HEIC/HEIF.

## Pourquoi Instagram étiquette des photos réelles

Meta dit lire les informations « générées par IA » des standards **C2PA** et **IPTC** ([annonce Meta, 2024](https://about.fb.com/news/2024/02/labeling-ai-generated-images-on-facebook-instagram-and-threads/)). Or les logiciels Adobe écrivent ces données :

- depuis août 2026, Adobe ajoute d'office un manifeste C2PA quand un outil **génératif** sert, même une fois (Suppression générative, Remplissage génératif). Le réglage « Content Credentials » à l'export ne l'enlève pas ;
- ce manifeste contient `compositeWithTrainedAlgorithmicMedia`, la valeur qui déclenche l'étiquette ;
- un cas signalé sur le forum Adobe associe aussi l'étiquette au seul champ EXIF `Software` d'un export Lightroom. Ce n'est pas confirmé. L'option « effacer le nom du logiciel » est donc active par défaut, et vous pouvez la couper.

Les outils non génératifs (Débruitage IA, Super résolution, Flou d'objectif) n'écrivent pas de marqueur génératif selon Adobe.

## Limites, et ce que provenote ne fait pas

- **Il ne retire pas les filigranes invisibles** inscrits dans les pixels (SynthID de Google, TrustMark d'Adobe, Stable Signature de Meta). Il n'essaie pas.
- **Il ne garantit pas que l'étiquette disparaisse.** Une plateforme peut aussi analyser l'image elle-même.
- **Il dit la vérité sur le fichier.** Si un marqueur décrit une vraie création ou retouche générative, provenote le signale clairement, et demande une confirmation explicite avant de nettoyer ce fichier. Retirer la déclaration ne retire pas la retouche. Dire qu'une image est générée reste votre responsabilité.
- Il ne vérifie pas les signatures C2PA : il les détecte et les retire.

## Confidentialité

Rien ne quitte votre ordinateur. L'app web fonctionne dans le navigateur, et sa politique de sécurité (`connect-src 'none'`) interdit au navigateur tout envoi réseau. Testez en mode avion. L'app macOS n'a aucun code réseau.

## Utiliser

### Web

```sh
pnpm install
pnpm --filter @provenote/web dev
```

### macOS (14 Sonoma ou plus récent)

```sh
apps/macos/scripts/build-app.sh
open apps/macos/build/Provenote.app
```

Glissez des photos ou un dossier dans la fenêtre, ou faites « Ouvrir avec › provenote » dans le Finder. Les copies sont écrites à côté des originaux avec le suffixe `-provenote`.

## Architecture

```
packages/core   Moteur TypeScript sans dépendance : analyse et réécriture octet par octet.
apps/web        Vite + React. Le moteur tourne dans un Web Worker.
apps/macos      SwiftUI. Le même moteur tourne dans JavaScriptCore, fourni par macOS.
```

Le moteur ne décode jamais l'image. Il réécrit seulement les segments de métadonnées :

- JPEG, PNG, WebP : il reconstruit la liste des segments ou des blocs, recalcule les CRC du PNG, les drapeaux `VP8X` du WebP, et les décalages MPF des JPEG à plusieurs images (cartes de gain HDR) ;
- HEIC : les emplacements des éléments sont des positions absolues dans le fichier, donc provenote écrit **en place**, à taille constante. Le manifeste C2PA devient une boîte `free` remplie de zéros, le XMP est complété par des espaces.

## Développer

```sh
pnpm install
pnpm test        # tests du moteur ; exiftool, c2patool et sips servent d'oracles s'ils sont installés
pnpm build
```

`scripts/make-fixtures.sh` régénère les images de test (`sips`, `cwebp`, `c2patool`, `exiftool`).

Vous avez un fichier étiqueté par une plateforme ? Ouvrez une issue avec l'audit (pas besoin de l'image). Les exports réels sont les meilleurs cas de test.

## Licence

MIT. Les images de test `adobe-*` viennent de [c2pa-org/public-testfiles](https://github.com/c2pa-org/public-testfiles) (CC BY-SA 4.0).
