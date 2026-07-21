# Plan en 2 phases (~8 crédits)

## Phase 1 — Coopératives & suivi (≈4 crédits)

### 1. CMS Coopérative complet (`/cooperatives/$id`)

Étendre les onglets existants avec :

- **Membres** : gestion complète (déjà en place — ajout des membres et vérifier ajout manuel par email pour dirigeants).
- **Annonces** : onglet « Produits » permettant aux dirigeants d'ajouter/modifier/désactiver les annonces liées à la coopérative (réutilise le formulaire d'annonce existant, filtré par `cooperative_id`).
- **Portefeuille** : cotisations depots + retraits (payout request depuis la trésorerie coop vers MoMo dirigeant).
- **Tontines** : nouvelle table `coop_tontines` (cycle, montant, membres, tour actuel) + fonction `tontine_payout` qui crédite le membre du tour et débite la coop.
- **Épargne membre** : réutilise le portefeuille `savings` existant côté user + vue agrégée dans l'onglet.
- **Commission coop** : slider déjà présent — vérifier persistance et affichage sur les annonces.

### 2. Retirer toutes les mentions « DEMO »

Recherche `rg -i "demo|démo|démonstration"` dans `src/` puis suppression ciblée des badges/textes/seed visibles côté user (garder les fonctions de seed pour dev mais retirer les CTAs UI).

### 3. Suivi live satellite (audit)

Vérifier que `LiveDeliveryMap` avec vue et pano satellite s'affiche bien pour :

- Client (`/orders/$id`)
- Transporteur (`/deliveries`)
- Admin (`/admin` via `OrdersLiveWidget` + accès `/orders/$id`)  
Corriger les cas où la carte ne charge pas (activation auto quand ou active live`paid`/`shipped`).

## Phase 2 — UX notifications & médias (≈4 crédits)

### 4. Liens de notifications intelligents (admin)

- Ajouter dans `/admin` une composition rapide : quand l'admin crée une notif, il choisit une **cible** (commande, annonce, coop, utilisateur) → le champ `link` est auto-rempli vers l'élément direct (`/orders/{id}`, `/listings/{id}`, `/cooperatives/{id}`) au lieu de `/admin`.
- Corriger les triggers existants qui envoient les admins vers `/admin` pour les commandes → pointer vers `/orders/{id}` pour lecture directe.

### 5. Lecteur média interne (formations)

- Composant `<MediaEmbed url>` qui détecte YouTube / TikTok / Vimeo et rend l'iframe intégrée (sans quitter la plateforme).
- Intégration dans `/trainings` (module `training_modules.video_url`) et dans les détails de module.
- Fallback : bouton « Ouvrir » pour les URLs non supportées.

## Détails techniques

- **Nouvelle table** : `coop_tontines (id, cooperative_id, name, cycle_amount_fcfa, frequency, current_turn, status)` + `coop_tontine_members (tontine_id, user_id, turn_order, paid_at)`.
- **Nouvelle fonction SQL** : `tontine_contribute(_tontine, _amount)` et `tontine_payout(_tontine)` (débite coop, crédite membre du tour).
- **RLS** : lecture pour membres de la coop, écriture pour officiers via `is_coop_officer`.
- **Trigger notif commande** : remplacer `link='/admin'` par `link='/orders/'||id` dans `notify_order_status`.
- **Migration** : ajout schéma tontines + fix triggers en une seule migration.
- **Frontend** :
  - `src/components/media-embed.tsx` (nouveau, ~40 lignes)
  - `src/routes/cooperatives.$id.tsx` : +onglets Annonces, Tontines
  - `src/routes/admin.tsx` : composeur de notification avec sélecteur de cible
  - `src/routes/trainings.tsx` : intégration `<MediaEmbed>`

## Ordre d'exécution

1. Migration SQL (tontines + fix triggers notifications) — 1 appel
2. Après approbation migration : code Phase 1 (coop tabs, retrait DEMO, audit map) en parallèle
3. Code Phase 2 (media-embed, admin notif composer) en parallèle
4. Vérification build

Voulez-vous que je démarre par la migration ?