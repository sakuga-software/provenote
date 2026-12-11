# Politique de sécurité

## Versions maintenues

| Partie | Maintenue |
| --- | --- |
| L'app web (<https://provenote.fr>) | Le dernier commit de `main` |
| L'app macOS | La dernière version publiée |

## Signaler une vulnérabilité

N'ouvrez pas d'issue publique. Signalez-la en privé sur GitHub :
<https://github.com/sakuga-software/provenote/security/advisories/new>,
ou par e-mail à **security@sakuga.dev**.

Indiquez :

- ce qu'un attaquant peut faire, par exemple lire une photo ou faire sortir une donnée du navigateur ;
- les étapes pour reproduire, avec un fichier d'exemple si possible ;
- la version : le commit de `main` ou la version de l'app macOS.

Une petite équipe maintient provenote. Nous essayons de répondre sous 7 jours.
Nous ne garantissons pas ce délai, et il n'y a pas de prime.

## Périmètre

provenote lit et réécrit des fichiers sur votre machine, sans réseau. L'app web
interdit toute connexion par sa Content Security Policy (`connect-src 'none'`).
Un moyen de contourner cette règle, ou une copie dont les pixels changent, entre
dans le périmètre.
