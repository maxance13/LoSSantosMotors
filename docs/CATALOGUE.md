# Catalogue et état de livraison

## Références

| Origine | Affichées en démo | Brouillons |
| --- | ---: | ---: |
| GTA V, données DurtyFree et aperçus FiveM | 546 | 4 |
| Gabz | 0 | 91 |
| SpiritsCreations | 0 | 71 |
| Vanillaworks Extended 2.5 | 0 | 181 |
| IVPack 1.0.280 | 0 | 24 |

Les 546 fiches visibles représentent 486 voitures, 51 motos et 9 vélos. Les 917 codes distincts ne valent pas validation sur une instance FiveM. L'objectif de 1 000 modèles nécessite d'autres packs autorisés et un contrôle sur le serveur cible. Les quatre codes sans visuel sont arbitergt, astron2, cyclone2 et s95. Les prix, quantités, remises et raretés sont des propositions RP. Les notes sur 100 normalisent MaxSpeed, Acceleration, MaxBraking et MaxTraction avec les références 58, 0,39, 1,35 et 3, plafonnées à 100. Les classes combinent vitesse et accélération. Le script distingue les transmissions par DriveBiasFront. Les catégories et options demandent une vérification par modèle.

- [DurtyFree](https://github.com/DurtyFree/gta-v-data-dumps) fournit les caractéristiques et les noms via vehicles.json et vehicleHandlings.json.
- [FiveM Vehicle Models](https://docs.fivem.net/docs/game-references/vehicle-references/vehicle-models/) fournit les aperçus de consultation. Le dossier local public/img sert de cache. N'intégrer aux livraisons publiques que des médias avec droits confirmés.
- [SpiritsCreations](https://github.com/SpiritsCreations/FiveM-Lore-Friendly-Pack) fournit un index de noms, auteurs et liens. Aucun véhicule moddé, modèle 3D, script ou pack de ce dépôt n'est redistribué. Les conditions du pack restreignent notamment la redistribution et la monétisation. Chaque auteur peut ajouter des conditions.
- Les quatre illustrations de la page d'accueil ont été générées pour cette version. Les licences des polices et des bibliothèques visuelles figurent dans docs/licences.

## Packs moddés

La rubrique publique `/packs` répertorie les noms, codes, crédits et sources des 367 modèles moddés sélectionnés dans les fichiers de référence. Elle ne lit aucune note privée de gestion. Les fiches commerciales restent en brouillon. Une fois la publication validée, le lien du modèle mène au showroom.

- [Gabz](https://fivem.gabzv.com/category/subscription-2) fournit 89 fiches individuelles pour 91 codes retenus. Les variantes Marinara et Tokage sont explicitement nommées par le créateur. Les modèles homonymes d’autres packs sont identifiables par leur code propre et leur provenance. Le lien de chaque entrée pointe vers la fiche correspondante. Vérifier la version installée et le droit d’utilisation individuel ou via [l’abonnement véhicules](https://fivem.gabzv.com/package/6108207).
- [Vanillaworks Extended](https://www.gta5-mods.com/vehicles/vanillaworks-extended-pack-add-on-oiv-tuning-liveries-vanillaworks-and-other-modders) fournit les codes et crédits par véhicule dans son [inventaire](https://docs.google.com/spreadsheets/d/1nsKD_oBc1Wsmkdye934Y7DRX4lrB16xZ/edit#gid=765355134). Les préfixes vwe_, vweo_ et vwes_ distinguent les modules. Les remplacements sont exclus. Créditer les auteurs et obtenir leur accord pour FiveM sauf autorisation déjà publiée.
- [IVPack](https://www.gta5-mods.com/vehicles/ivpack-gtaiv-vehicles-in-gtav) fournit les codes et les crédits collectifs. Confirmer l’auteur de chaque modèle, les droits et sa version sur le serveur avant validation.
- Le serveur ajoute les entrées absentes de `data/packs.json` au démarrage, sans écraser les fiches existantes. Les collisions de code et de hash sont ignorées. L’import ne contient aucun fichier du jeu et n’installe aucune ressource FiveM.

Dans **Gestion → Inventaire**, filtrer par pack. Vérifier le modèle dans la ressource installée, le type, les réglages, les crédits et les droits. Ajouter un visuel autorisé, le prix RP et le stock avant de valider la fiche. Pour retirer une référence de l’annuaire public, modifier également le fichier de référence correspondant.

## Mise à jour

Le fichier data/catalogue.json initialise une base vide. Pour examiner les évolutions, lancer `node scripts/seed.mjs --refresh` après récupération des images. Le résultat data/candidat.json n'écrase ni le catalogue initial ni la base active. Examiner les différences et importer les nouvelles références comme brouillons. La sélection filtre les types, classes, usages et variantes explicitement exclus. Un contrôle humain reste nécessaire.

Dans Gestion → Imports, utiliser un tableau JSON, un CSV UTF‑8 séparé par des virgules ou un fichier vehicles.meta. Une archive ZIP limitée aux métadonnées JSON, CSV et vehicles.meta est acceptée. Aucun Lua n'est exécuté. Les codes existants et collisions de hash sont ignorés. Les nouvelles références restent invisibles avec un stock nul. Exemple d'en-tête CSV et de fiche repris du PRD, déjà présents dans le jeu initial.

```csv
spawnCode,manufacturer,name,vehicleType,category,price,creator,pack,version,sourceUrl
bati901,Pegassi,Bati 901,motorcycle,Sportive,65000,LamboFreak,SpiritsCreations,main,https://github.com/SpiritsCreations/FiveM-Lore-Friendly-Pack
```

Le serveur accepte 12 Mo par fichier et 1 500 entrées par import. Le ZIP limite l'extraction à 50 fichiers et 6 Mo décompressés. Les fichiers handling.meta, carcols.meta, carvariations.meta et les manifestes ne sont pas interprétés automatiquement. L'édition manuelle permet d'ajouter les indices et les options contrôlées.

## Rendu

Le moteur cherche un GLB autonome autorisé dans `public/models/CODE.glb`, puis 24 à 36 images WebP numérotées à partir de zéro sous `public/frames/CODE/`, puis l'image du catalogue. Remplacer CODE par le spawn code. Fournir uniquement des fichiers validés, sans ressources externes. Le moteur 3D charge Three.js à la demande et gère caméra, zoom, rotation et libération des ressources. Les modèles, séries 360°, sons de moteurs et animations mécaniques ne sont pas fournis. Le son d'ambiance est synthétisé dans le navigateur, sur demande.

Les fonctionnalités avancées du PRD encore à réaliser incluent les écrans de livraison scénarisés, les profils historiques par constructeur, le système complet de succès, la gestion fine des modkits, la synchronisation bancaire et les essais en jeu. Le mode réservation fonctionne indépendamment du serveur RP.
