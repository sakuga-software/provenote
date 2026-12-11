# Contribuer

Merci de votre aide. Pour un gros changement, ouvrez d'abord une issue : on se
met d'accord sur l'approche avant le code.

## Installer

Il faut Node 22 et pnpm (la version de `packageManager`). L'app macOS demande
aussi Xcode et `exiftool` pour ses tests.

```sh
pnpm install
pnpm --filter @provenote/web dev
```

## Vérifier

Lancez ces commandes avant d'ouvrir une pull request. La CI les lance aussi.

```sh
pnpm typecheck
pnpm test        # vitest, sur les images de test de packages/core
pnpm build
```

`scripts/make-fixtures.sh` régénère les images de test.

## Pull requests

- Une pull request par sujet. Le titre devient le message du commit squashé.
- Aucune donnée ne doit quitter le navigateur : ne relâchez pas la Content
  Security Policy de `apps/web/vite.config.ts` et `apps/web/nginx/`.
- N'ajoutez jamais une vraie photo d'un tiers aux tests ou à la démo sans son accord.
