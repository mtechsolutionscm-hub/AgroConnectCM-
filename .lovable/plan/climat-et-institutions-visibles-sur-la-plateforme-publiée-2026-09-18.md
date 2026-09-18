# Climat et institutions visibles sur la plateforme publiée

## Résultat attendu

- L’administration affiche clairement un espace **Climat** complet pour créer, importer, modifier, publier, suspendre/réactiver et supprimer les alertes.
- L’administration affiche un espace **Institutions** pour créer une institution, choisir ses menus, activer/désactiver son accès et gérer ses comptes.
- Une page publique dédiée permet aux agents institutionnels de se connecter avec leurs identifiants, puis les dirige vers leur tableau de bord configuré.
- Les pages Climat et Institution affichent immédiatement les données deja publier et modifiable et menus autorisés, sur mobile et ordinateur.

## Mise en œuvre

1. Rendre le CMS Climat directement accessible depuis la console d’administration, sans devoir chercher dans un second écran.
2. Conserver les fonctions existantes d’ajout, édition, import IA, publication, suspension/réactivation, suppression et export, puis corriger leurs états et libellés si nécessaire.
3. Compléter le CMS Institutions avec gestion de l’état actif, des menus et des comptes institutionnels.
4. Ajouter une page publique de connexion institutionnelle avec email/identifiant et mot de passe, retour sécurisé vers `/institution`, et message clair si le compte n’est pas encore rattaché.
5. Mettre à jour les menus pour exposer les accès Climat, Institutions et Connexion institutionnelle aux bons utilisateurs.
6. Vérifier les parcours réels dans l’aperçu sur petit et grand écran, contrôler les erreurs, puis lancer la publication demandée après le contrôle de sécurité.

## Détails techniques

- Réutiliser l’authentification existante et les rattachements `institution_members`; aucun mot de passe ne sera stocké en clair dans une nouvelle table.
- Les droits d’administration restent validés côté serveur.
- Les menus institutionnels restent configurables par institution et les données restent en lecture seule côté institution.
- Ajouter les métadonnées propres aux nouvelles pages publiques.