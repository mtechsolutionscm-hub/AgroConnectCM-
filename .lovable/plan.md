## 1. Attribution des photos aux bons produits

Chaque image uploadée est routée vers le **slug** correct du `product_catalog` (aucun mélange de types) :

| Image | Slug produit | Type |
|---|---|---|
| `2d2.38.49.jpeg` (oignons rouges + sacs) | `oignon` | légume |
| `22.17.02c.jpeg` (oignons violets tas) | `oignon` (photo alt) | légume |
| `22.17.02.jpeg` (gros tubercules bruns) | `igname` | tubercule |
| `22.49d.07.jpeg` (patates douces + sacs) | `patate-douce` | tubercule |
| `22.25.03.jpeg` (maïs blanc 100 kg) | `mais` (variante blanche) | céréale |
| `22d.25.03.jpeg` (maïs jaune sacs) | `mais` (variante jaune) | céréale |
| `22d.34.37.jpeg` (haricots rouge/blanc/coco…) | `haricot` | légumineuse |
| `22d.34.38.jpeg` (riz bijoux/parfumé/cassé) | `riz` | céréale |
| `atd_22.52.06.jpeg` (miel bocaux + rayons) | `miel` | transformé |

Chaque fichier est poussé sur Lovable Assets (CDN) puis :
- `product_catalog.image_url` renseigné pour affichage vignette
- toutes les photos d'un même produit stockées dans `product_catalog.image_urls text[]` (nouvelle colonne) pour la galerie et la publication marché

## 2. Enrichir la table `product_catalog`

Migration ajoutant :
- `description text` — description type (variétés, saisons, conservation)
- `image_urls text[] default '{}'` — galerie (5–10 photos)
- `reference_price_cfa integer` — prix de référence indicatif FCFA
- `default_unit_label text` — libellé unité (« kg », « sac 100 kg », « bocal 500 g »…)

Puis seed des descriptions + prix de référence pour les 9 produits ci-dessus (ex : Haricot rouge 2000 FCFA/kg, Riz parfumé 1500 FCFA/kg — lus directement sur les cartons des photos).

## 3. Nouvel onglet CMS admin « Catalogue produits »

Dans `src/routes/cms.tsx` → `AdminCms`, un onglet **Catalogue** avec :

- Liste paginée des 42 produits (vignette, nom, catégorie, prix ref, statut « publié sur marché » ou non)
- Bouton **Éditer** → formulaire :
  - Nom FR / EN / local
  - Catégorie (select existant), unité par défaut
  - Description longue (Textarea)
  - Prix de référence FCFA
  - **Uploader 5–10 photos** (composant `ListingImageUploader` déjà en place)
- Bouton **Enregistrer** → update `product_catalog`
- Bouton **Publier sur le marché** :
  - crée (ou met à jour si déjà lié) un `listings` système appartenant à l'admin, avec `product_catalog_id` renseigné, titre = `name_fr`, description, catégorie, unité, `price_cfa = reference_price_cfa`, `image_urls` = photos du catalogue, `is_active = true` (validation 5–10 photos respectée)
  - toast « Publié sur le marché » puis la fiche apparaît immédiatement sur `/` (marché) et `/prix`

Un badge « Publié » s'affiche sur la ligne quand un listing lié existe déjà ; le bouton devient **Mettre à jour le marché**.

## 4. Sécurité & accès

- Édition catalogue : réservée `role = admin` (garde côté RLS + UI cachée sinon)
- `product_catalog` reste lisible par `anon` (SELECT public déjà en place)
- La publication marché passe par une **server function** `publishCatalogItem` (`requireSupabaseAuth` + check `has_role('admin')`) — évite d'exposer les writes admin côté client

## 5. Détails techniques

```text
supabase/migrations/<ts>_product_catalog_enrich.sql
  ALTER TABLE product_catalog
    ADD COLUMN description text,
    ADD COLUMN image_urls text[] NOT NULL DEFAULT '{}',
    ADD COLUMN reference_price_cfa integer,
    ADD COLUMN default_unit_label text;
  GRANT UPDATE ON product_catalog TO authenticated;  -- RLS policy admin-only
  CREATE POLICY "product_catalog admin write" ON product_catalog
    FOR ALL TO authenticated
    USING (has_role(auth.uid(),'admin'))
    WITH CHECK (has_role(auth.uid(),'admin'));
  -- seed image_url + image_urls + description + reference_price_cfa
  -- pour oignon, igname, patate-douce, mais, haricot, riz, miel
```

```text
src/lib/catalog.functions.ts       (nouveau)  publishCatalogItem, updateCatalogItem
src/routes/cms.tsx                  ajout onglet Catalogue dans AdminCms
```

Ordre d'exécution : upload assets → migration + seed → server fns → UI onglet Catalogue → test de publication sur `/`.
