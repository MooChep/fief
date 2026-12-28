# Le Fief

L'application de budget et d'épargne de la famille.

## Démarrer sur l'ordinateur

1. Installez [Node.js](https://nodejs.org), version LTS (22 ou plus).
2. Double-cliquez sur `demarrer.bat`. Le premier démarrage prend quelques minutes.
3. Le navigateur s'ouvre sur http://127.0.0.1:3200. La fenêtre noire affiche le code d'invitation pour créer vos deux accès.

Fermez la fenêtre noire pour arrêter.

## Vos données

Tout est dans le dossier `donnees` : la base `fief.sqlite` et les sauvegardes. Copiez ce dossier pour tout sauvegarder, application arrêtée. Il n'est jamais envoyé avec le code.

Dans l'application, **La Forge > Exporter toutes les données** télécharge un fichier .zip avec des tableaux CSV et une copie complète de la base, sans les mots de passe. Le fichier LISEZ-MOI.txt qu'il contient explique comment tout remettre en place.

Avant chaque mise à jour qui transforme la base, une copie est gardée dans `donnees/sauvegardes`.

## Importer les relevés

Le Fief lit les relevés de compte PDF du Crédit Mutuel, de La Banque Postale et de Sumeria, tels que la banque les donne. Déposez-les tous ensemble, dans n'importe quel ordre. Un relevé édité en septembre va dans le bilan de septembre, et chaque compte garde ses propres dates.

- **Au point de départ**, déposez tous les relevés à rattraper. Les comptes et leurs soldes viennent des plus anciens. Seuls les comptes sans relevé, comme Revolut, se remplissent à la main.
- **Sumeria** va du premier au dernier jour du mois : le bilan de septembre se complète donc à partir du 1er octobre.
- **Chaque mois**, déposez les nouveaux relevés dans le Conseil du Trésor.
- Un relevé est refusé si ses opérations ne donnent pas exactement son nouveau solde, s'il manque un relevé avant lui ou s'il recompte des jours déjà importés.
- Les PDF ne sont pas gardés : seules les opérations et les soldes le sont.

Pour repartir de zéro : **La Forge > Recommencer les imports**. Les coffres, les catégories, le prêt et la mémoire des choix restent.

## Installer sur un serveur

Le serveur doit avoir Git et Docker.

```
git clone <adresse du dépôt> fief
cd fief
cp .env.example .env
nano .env
docker compose up -d --build
```

Dans `.env`, choisissez un code d'invitation long : il sert à créer vos deux accès. L'application écoute sur le port 3200, seulement depuis le serveur lui-même. Pour l'ouvrir sur Internet, placez devant un serveur web avec un nom de domaine et HTTPS (Caddy, Nginx ou Traefik).

Mettre à jour : `git pull && docker compose up -d --build`. Les données restent dans le volume Docker `fief-donnees`.

## Pour les développeurs

`npm run dev`, `npm test`, `npm run typecheck`. Les règles de calcul sont dans `src/lib/calcul.ts`, les écritures dans `src/lib/actions.ts`, les lectures dans `src/lib/etat.ts`. La lecture des PDF est dans `src/lib/pdf.ts` et `src/lib/releves.ts`, le classement dans `src/lib/classement.ts`. Les tests utilisent de faux relevés (`tests/faux.ts`) : ne mettez jamais de vrai relevé dans le dépôt.
