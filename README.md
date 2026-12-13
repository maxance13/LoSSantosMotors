# Los Santos Motors

Concession virtuelle francophone pour GTA V RP et FiveM. Cette version autonome gère une réservation, de la consultation d'un modèle à sa livraison confirmée par le vendeur. Aucun paiement en argent réel. Aucun compte de démonstration ni secret prédéfini.

## Démarrage sous Windows

Avec Node.js 24 LTS (24.12 ou ultérieur), ouvrir `Lancer.cmd` à la racine du dossier, puis http://127.0.0.1:3000. Le premier lancement utilise Internet pour installer les dépendances Windows. Garder la fenêtre ouverte. Lancer une seule instance à la fois, y compris si OneDrive réplique ce dossier sur plusieurs ordinateurs. Éviter la synchronisation de la base pendant les écritures et arrêter le serveur avec Ctrl+C avant de changer de machine.

## Installation

Utiliser Node.js 24 LTS (24.12 ou ultérieur), npm et curl. Les commandes se lancent à la racine du dépôt.

```sh
npm ci
npm run setup
npm start
```

Ouvrir http://localhost:3000. Le premier démarrage initialise PostgreSQL embarqué dans `.runtime/pg`. Utiliser une seule instance à la fois sur un disque persistant. Le dossier `.runtime/media` contient les images ajoutées via l'administration. Sauvegarder ces deux dossiers ensemble après arrêt du processus. Les tests utilisent leurs propres bases temporaires.

`npm run setup` appelle le script de récupération des aperçus FiveM puis compile le module Three.js et vérifie les types. Les aperçus de tiers sont absents de Git. Le script télécharge uniquement les WebP référencés auprès de docs.fivem.net et contrôle les fichiers. Relancer la commande pour reprendre un téléchargement interrompu. Les images générées pour la mise en avant sont illustratives. Vérifier les droits de tous les médias avant exposition publique.

## Utilisation

- Dans **Connexion**, créer un compte avec un pseudonyme, un nom de personnage RP et un mot de passe de 12 caractères ou plus. Les favoris invités sont locaux et rejoignent le compte lors de la connexion.
- Dans **Catalogue**, chercher par modèle, constructeur ou spawn code. Les flèches changent la sélection, Entrée l'ouvre, Q et E changent de catégorie, Échap revient en arrière. Le comparateur accepte quatre véhicules.
- Dans le showroom, changer la lumière, le décor ou le zoom. Les modèles vedettes proposent aussi une illustration. La couleur du configurateur donne un aperçu approximatif de la teinte. Les jantes et vitres figurent au devis sans simulation géométrique.
- Le serveur recalcule le devis et bloque le stock à la réservation. Une annulation le libère. Un compte peut avoir cinq demandes au statut « Réservée » et une commande active par modèle.
- Les rendez-vous affichent le fuseau de Paris. Les saisies du navigateur utilisent l'heure locale du joueur.

## Administration

1. Créer le compte de l'administrateur depuis l'interface et vérifier son identifiant.
2. Arrêter le serveur. Dans le même environnement et avec le même `DATA_DIR`, exécuter `npm run admin -- identifiant --confirm` en remplaçant « identifiant » par le compte contrôlé. Cette action hors ligne révoque ses sessions et laisse une trace en base. Ne jamais ouvrir deux processus sur le même dossier PGlite.
3. Relancer le serveur, se reconnecter puis ouvrir **Profil → Gestion** ou `/admin`.

| Rôle | Droits supplémentaires |
| --- | --- |
| Client | Réservations, favoris, garage, configurations, rendez-vous personnels |
| Vendeur | Ventes, suivi des paiements RP, agenda et commissions personnelles |
| Manager | Prix, remises, stocks, opérations groupées et chiffre d'affaires |
| Directeur | Création, duplication, édition des fiches, images et archivage |
| Admin | Gestion de l'équipe, commissions, imports, journal et mode de vente |

**Gestion → Inventaire** permet d'éditer chaque fiche. Les champs techniques avancés sont éditables en JSON. Les options reconnues sont `paint`, `finish`, `wheels` et `glass`. Confirmer leur compatibilité avec la ressource installée avant validation. Pour publier un brouillon, renseigner ses métadonnées, son tarif, une image WebP ou PNG, ses droits et sa version, contrôler le spawn et le modèle sur le serveur, puis cocher les validations et la publication. Cette attestation est humaine. Dans **Gestion → Ventes**, choisir entre consultation seule et réservation RP. La confirmation d'un paiement, d'un remboursement ou d'une remise de clés se fait après l'action réelle en jeu.

## Déploiement Render et Neon

Le service web Node.js utilise `npm ci --include=dev && npm run build` et `npm start`. Le serveur lit l'origine HTTPS dans `RENDER_EXTERNAL_URL` sauf si `SITE_URL` est définie. Le point `/healthz` confirme le chargement du catalogue. Les aperçus manquants sont récupérés à la demande sur le domaine de documentation FiveM pour les codes connus. Les fichiers d'administration sont conservés dans PostgreSQL distant.

Sur Render, configurer `DATABASE_URL` dans les secrets du service, avec une connexion PostgreSQL TLS directe à la base dédiée Neon. Aucun repli local n'est autorisé sur Render. Avant une migration, sauvegarder la base et tester le schéma sur une branche séparée. Le script de création initialise une base vide. Pour les évolutions ultérieures, appliquer explicitement les migrations contrôlées. Les tests isolent leur stockage et ignorent la connexion distante.

`INDEX_CATALOG=true` ouvre l'indexation du catalogue de démonstration sous HTTPS, sans valider les modèles sur FiveM. `PUBLIC_SITE=true` active la sélection stricte des fiches vérifiées. Garder les validations des transactions en jeu et le pont FiveM désactivés tant que l'identité des joueurs et le serveur ne sont pas raccordés. L'administration distante doit être attribuée explicitement à un compte confirmé. Ne jamais transmettre de secret dans Git.

## Environnement et sécurité

| Variable | Effet |
| --- | --- |
| PORT | 3000 par défaut |
| SITE_URL | Origine exacte du site, avec protocole et port éventuel, sans chemin. Sert au contrôle d'origine et aux URL SEO |
| DATA_DIR | Dossier privé persistant. Valeur par défaut `.runtime` |
| PUBLIC_SITE | `true` exige une origine HTTPS, autorise l'indexation des pages publiques et exclut les modèles sans validation serveur. Par défaut, démonstration privée en noindex |
| TRUST_PROXY | `1` uniquement derrière un unique proxy de confiance qui réécrit les en-têtes et empêche l'accès direct au processus |
| FIVEM_SECRET | Secret aléatoire partagé avec un service serveur, au moins 32 caractères. Sans secret, le pont refuse les requêtes |

Les indicateurs SEO ne protègent pas un site privé. Restreindre l'accès au niveau du réseau ou du proxy. En production, terminer TLS sur un proxy, configurer ses limites d'upload, conserver les secrets hors du dépôt, automatiser les sauvegardes chiffrées et tester leur restauration. Prévoir une politique de conservation des données RP et des journaux, un deuxième facteur pour l'équipe et une revue indépendante avant ouverture à grande échelle. Le service utilise scrypt, des sessions opaques stockées sous forme d'empreinte pendant 12 h, HttpOnly, SameSite et Secure sous HTTPS. Les écritures web nécessitent une origine conforme et l'en-tête X-LSM. Les quotas sont locaux au processus. Le serveur sépare accès applicatifs avec rôle PostgreSQL restreint et opérations privilégiées d'authentification, de migration et de synchronisation.

Le site génère le HTML sur le serveur avec titres, descriptions, URL canoniques, cartes sociales et données structurées JSON-LD. Les fiches n'annoncent aucun tarif réel aux moteurs de recherche. Les filtres, profils et parcours transactionnels sont en noindex. Après validation des contenus, configurer l'origine publique, activer PUBLIC_SITE et soumettre `/sitemap.xml` à Search Console. Mesurer les Core Web Vitals sur le domaine de production.

## Contrôles

```sh
npm run build
npm test
npm run browser
npm run load
npm audit
```

Le test navigateur utilise Chromium à l'emplacement `/usr/bin/chromium`, personnalisable via `CHROMIUM`. Les tests écoutent les ports 3178, 3180 et 3181. Le test de charge est local et limité au catalogue. Les vérifications automatisées ne constituent pas une certification de sécurité.

Voir [le périmètre et les sources](docs/CATALOGUE.md), [le protocole FiveM](docs/FIVEM.md) et le PRD fourni séparément.
