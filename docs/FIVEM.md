# Contrat du pont FiveM

Le site fonctionne de manière autonome. Les trois routes de serveur à serveur restent désactivées en l'absence de FIVEM_SECRET. Le projet fournit le côté HTTP et ses tests. L'adaptateur ESX, QBCore ou Qbox, la liaison vérifiée entre compte et personnage, la banque et la remise réelle des clés dépendent du serveur cible.

## Requêtes

Utiliser POST, TLS et application/json. Signer le chemin sans domaine ni paramètres, l'horodatage Unix en secondes, le nonce et les octets exacts du corps, séparés par un saut de ligne LF. Aucun saut de ligne après le corps sauf s'il en contient déjà un. Fournir X-Time, X-Nonce (UUID différent pour chaque tentative) et X-Signature (HMAC SHA-256 en minuscules hexadécimales). Le serveur impose une différence d'horloge inférieure à 90 secondes et refuse un nonce déjà utilisé.

| Route | Corps et effet |
| --- | --- |
| /api/fivem/sync | Envoyer {}. Retourne les commandes en attente de paiement ou prêtes à livrer |
| /api/fivem/payment-result | Envoyer id, owner, amount et success à true après paiement confirmé |
| /api/fivem/delivery-result | Mêmes champs et plate de 2 à 8 caractères après livraison confirmée |

Les champs id et owner sont les UUID de la commande et du compte web. amount est le total entier RP fourni par la concession. Le serveur vérifie leur concordance et l'état de la commande, puis journalise la transition. L'API ne déclenche pas de débit. L'adaptateur doit conserver un registre avec une clé unique par opération et par commande, contrôler le personnage associé et interroger sa banque avant toute reprise après incident. Ne jamais identifier un joueur uniquement par son nom RP. Après un incident, rapprocher les statuts avant toute action manuelle. Éviter les validations manuelles concurrentes sur une transaction gérée par le pont.

La ressource cliente ne doit jamais connaître le secret. Séparer les environnements, limiter le pont aux adresses de confiance et prévoir une rotation de clé. Les tests utilisent un secret temporaire et n'appellent aucun serveur de jeu.
