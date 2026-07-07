
## Goal

Transformer `/admin` et `/cms` en un vrai back-office professionnel : navigation homogène, en-têtes riches, KPI en direct, liens croisés vers les dashboards de chaque rôle, et couverture explicite des 6 types d'utilisateur (admin, producteur, coopérative, transformateur, transporteur, acheteur).

## Ce qui existe déjà (à conserver)

- `/admin` : 9 onglets (paramètres, agences, litiges, coops, commandes, utilisateurs, transactions, demandes de rôle, démo) — logique OK, présentation datée.
- `/cms` : onglets par rôle avec CRUD annonces, coops, formations, transformations, agences, panier.
- Dashboards rôle : `/dashboard`, `/coop-dashboard`, `/gic-dashboard`, `/deliveries`, `/orders`, `/wallet`, `/profil`.

## Changements

### 1. Shell back-office partagé — nouveau `src/components/backoffice-shell.tsx`
- En-tête sticky : titre + sous-titre + badge rôle + fil d'Ariane.
- Barre latérale (desktop) / drawer (mobile) commune à `/admin`, `/cms`, `/admin/focal-points`, avec sections :
  - **Pilotage** (Admin uniquement) : Vue d'ensemble · Commandes · Litiges · Transactions · Utilisateurs · Demandes de rôle · Points focaux · Paramètres
  - **Contenu** : mes annonces, coop, formations, transformations, agence, panier — filtré selon `roles`
  - **Mon espace** : liens directs vers `/dashboard`, `/coop-dashboard`, `/deliveries`, `/wallet`, `/profil`, `/notifications`
- Contrôle actif via `useRouterState`, collapsible mobile.

### 2. Admin — refonte `src/routes/admin.tsx`
- Nouvel onglet **Vue d'ensemble** en premier : 6 KPI cards (CA plateforme du jour/semaine/mois, commandes actives, litiges ouverts, agences en attente, demandes de rôle, utilisateurs actifs 7j) alimentés par requêtes existantes + `wallet_transactions`.
- Sparkline commandes 14 jours (SVG maison, pas de dépendance).
- File d'action rapide : « À traiter maintenant » regroupant litiges + demandes rôle + agences en attente avec CTA en un clic.
- Chaque onglet actuel gagne : titre + description + compteur + état vide illustré + tableau zébré cohérent.
- Suppression du `Tabs` horizontal saturé → passage à la barre latérale du shell ; chaque section devient une sous-vue.

### 3. CMS — refonte `src/routes/cms.tsx`
- Hero : nom, avatar, rôles actifs, CTA « Demander un nouveau rôle » (lie `/profil`).
- Cartes "Mes espaces" par rôle avec lien direct vers le dashboard correspondant.
- Section CRUD spécifique par rôle regroupée dans le shell (au lieu des onglets internes).
- Onglet **Acheteur** enrichi : panier + historique commandes + adresses favorites.
- Onglet **Transformateur** : lot de transformation + intrants + coûts (déjà partiellement là, on complète l'UI vide).
- Ajout **Producteur (customer marketplace)** manquant → aucun ; tous les rôles couverts.

### 4. Liens transverses
- Depuis `/admin` : lien vers profil utilisateur, vers commande détail, vers coopérative publique.
- Depuis `/cms` : chaque item CRUD renvoie vers sa fiche publique (`/listings/$id`, `/cooperatives/$id`, `/trainings`).
- Depuis les dashboards rôle : bouton « Gérer mon contenu » → `/cms`.
- Nav header : ajout icône "Back-office" visible pour admin + rôles pro, cachée pour acheteur simple.

### 5. Design pro
- Palette back-office neutre (fond `bg-muted/30`, cartes blanches, header foncé `forest`).
- Typo : titres `font-display`, labels uppercase tracking-wider.
- Icônes cohérentes lucide, badges statut colorés (vert/ambre/rouge).
- États vides avec illustration emoji + CTA.
- Tables responsive (`overflow-x-auto`, sticky header).

## Fichiers

- `src/components/backoffice-shell.tsx` (nouveau)
- `src/components/backoffice-nav.ts` (nouveau — items par rôle)
- `src/routes/admin.tsx` (refonte — garde toute la logique, remplace layout)
- `src/routes/cms.tsx` (refonte hero + shell, garde les composants CRUD)
- `src/routes/admin.focal-points.tsx` (adapter au shell)
- `src/components/nav-header.tsx` (ajout bouton Back-office pour rôles pro)
- `src/routes/dashboard.tsx`, `src/routes/coop-dashboard.tsx`, `src/routes/gic-dashboard.tsx`, `src/routes/deliveries.tsx` (petit bouton "Gérer mon contenu" → `/cms`)

## Hors périmètre (ne pas toucher)

- Logique métier / serveur / RLS / migrations : aucune modification.
- Composants `useAgentTracker`, `LiveDeliveryMap`, checkout, paiement Notchpay.
- Types Supabase.

## Vérification

- Typecheck.
- Vérif visuelle sur `/admin`, `/cms`, `/dashboard`, `/coop-dashboard` (desktop + mobile viewport).
- Chaque item du menu latéral doit ouvrir la bonne section.

