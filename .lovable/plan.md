# Plan — 3 axes en parallèle

Prix minimum de commande passé à **1 000 FCFA** (fait à l'instant : `cart.tsx`, `checkout.tsx`, `checkout.functions.ts`, `admin.tsx`).

## Axe 1 — Base nationale (fondation, à faire en premier techniquement)

Nouvelles tables :

- `geo_regions` (10 régions du Cameroun) — code, nom
- `geo_departments` (~58) — code, nom, region_id
- `geo_communes` (~360) — code, nom, department_id
- `product_catalog` — slug, nom FR, nom EN, nom local, catégorie, unité par défaut, saisonnalité (mois début/fin), image

Ajouts colonnes :

- `listings.region_id`, `listings.department_id`, `listings.commune_id`, `listings.product_catalog_id` (tous nullables pour compatibilité)
- `profiles.region_id`, `profiles.department_id`, `profiles.commune_id`
- `market_prices.region_id`, `market_prices.product_catalog_id`

Seed : 10 régions + 58 départements + ~360 communes + ~40 produits standards (via migration).

RLS : lecture publique (`TO anon` SELECT) sur les 4 tables référentielles.

## Axe 2 — Confiance

**Badge "Producteur vérifié" — auto via coopérative :**

- Nouvelle colonne `cooperatives.is_verified` (bool, admin toggle) + `cooperatives.verified_at`
- Vue/fonction SQL `is_verified_producer(user_id)` : true si membre approuvé d'une coopérative vérifiée
- Composant `<VerifiedBadge />` affiché sur fiches profil, cartes vendeur, cartes annonce, page produit
- Onglet admin "Coopératives à vérifier" avec bouton Vérifier/Retirer vérification

**Avis post-livraison :**

- La table `reviews` existe déjà — on ajoute :
  - Bouton "Laisser un avis" sur `/orders/$id` quand `status='settled'` et pas d'avis existant
  - Formulaire modal (note 1-5 + commentaire)
  - Agrégat `avg_rating` + `review_count` calculés côté client sur les fiches vendeur et cartes annonce

**Traçabilité commande :**

- Timeline enrichie sur `/orders/$id` : origine (région/commune du vendeur) → récolte (date création annonce) → paiement → transporteur → livraison → règlement
- Réutilise données existantes, pas de nouvelle table

## Axe 3 — UX

**Recherche full-text :**

- Colonne générée `listings.search_tsv` (tsvector `french`) sur title + description + product_catalog.nom
- Index GIN
- Serveur fn `searchListings({ q, filters })` avec `websearch_to_tsquery`

**Filtres avancés sur `/listings` :**

- Sidebar (desktop) / drawer (mobile) : région, département, commune, catégorie, fourchette de prix, bio (checkbox), disponibilité immédiate (stock > 0), vendeur vérifié
- Chips actifs supprimables au-dessus des résultats
- URL search params synchronisés

**Tris :**

- Sélecteur : pertinence (par défaut si recherche) / prix ↑ / prix ↓ / plus récent / plus populaire (nb ventes)
- Proximité laissée hors scope première itération (nécessite geocoding lat/lng)

## Ordre d'exécution

```text
1. Migration : geo_regions + geo_departments + geo_communes + product_catalog
   + colonnes listings/profiles/market_prices + RLS + seed
2. Migration : cooperatives.is_verified + fn is_verified_producer
3. Migration : listings.search_tsv + index GIN
4. UI : sélecteurs cascade région→département→commune (composant réutilisable)
   utilisé dans formulaire annonce, profil, filtres
5. UI : badge vérifié partout où on affiche un vendeur
6. UI : refonte /listings avec filtres + recherche + tris
7. UI : formulaire avis post-livraison + agrégats
8. UI : timeline traçabilité enrichie /orders/$id
```

## Détails techniques

- Toutes les tables référentielles : `GRANT SELECT ... TO anon, authenticated`
- Tables de contenu utilisateur : RLS existante conservée, on ajoute juste des colonnes nullables
- Le seed géo + produits est dans une **migration** (pas seed runtime), donc reproductible
- Les colonnes ajoutées sont nullables → aucune annonce/profil existant n'est cassé
- `search_tsv` : colonne `GENERATED ALWAYS AS (...) STORED` — pas de trigger à maintenir

## Volume approximatif

- 1 grosse migration référentiels + seed (~400 lignes SQL)
- 1 migration confiance
- 1 migration recherche
- ~6 nouveaux composants React
- ~4 routes modifiées (`listings`, `orders.$id`, `sell` ou équivalent, `profile`)

Confirme et je lance étape par étape (chaque migration passe par ton approbation).
