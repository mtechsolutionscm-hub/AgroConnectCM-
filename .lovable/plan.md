# Plan — CMS global admin + Module Coopérative complet

Grand chantier livré en un lot. Base de données d'abord (une seule migration), puis fonctions serveur, puis UI.

## 1. Base de données (migration unique)

### Rôles internes coop
- Enum `coop_role` : `president`, `treasurer`, `secretary`, `member`.
- Ajouter colonne `role coop_role NOT NULL DEFAULT 'member'` à `cooperative_members`.
- Ajouter colonne `joined_at timestamptz DEFAULT now()`, `removed_at timestamptz`, `removed_reason text`.
- Fonction `is_coop_officer(_user, _coop)` (SECURITY DEFINER) → true si président/trésorier/secrétaire OU owner_id.
- Fonction `coop_member_role(_user, _coop)` (SECURITY DEFINER).

### Cotisations & répartitions coop
- Nouvelle table `coop_contributions` (cooperative_id, member_id, wallet_tx_id, amount_fcfa, note, created_at).
- Nouvelle table `coop_distributions` (cooperative_id, initiated_by, total_amount_fcfa, method `equal|weighted`, status, note, created_at, completed_at).
- Nouvelle table `coop_distribution_shares` (distribution_id, member_id, amount_fcfa, wallet_tx_id).
- RLS : lecture pour membres de la coop + admin ; écriture réservée aux officers + admin (via `is_coop_officer`).
- GRANTs pour `authenticated` + `service_role`.

### Extension du grand livre
- Nouvelles catégories `wallet_tx_category` : `coop_contribution`, `coop_distribution`.
- Mise à jour du trigger `post_wallet_tx_to_ledger` pour mapper vers `liability:coop_pool`.

## 2. Fonctions serveur

### `src/lib/coop-members.functions.ts` (nouveau)
- `listCoopMembers({ coop_id })` — membres + rôles + profils, réservée aux membres/officers/admin.
- `updateMemberRole({ coop_id, member_id, role })` — officer/admin, protection dernier président.
- `removeMember({ coop_id, member_id, reason })` — soft delete + notification.
- `inviteMember({ coop_id, email_or_phone })` — cherche profil existant, crée `cooperative_join_requests` pré-approuvée si trouvé, notifie sinon.
- `decideJoinRequest({ request_id, decision, note })` — approve/reject, met à jour `cooperative_join_requests.status` (le trigger `notify_join_request` gère l'insertion membre).

### `src/lib/coop-wallet.functions.ts` (nouveau)
- `getCoopFinance({ coop_id })` — solde wallet coop + 50 derniers mouvements + totaux cotisations/distributions.
- `contributeToCoop({ coop_id, amount_fcfa, note })` — débite wallet perso `general` du membre, crédite wallet coop, enregistre `coop_contributions`.
- `initiateDistribution({ coop_id, amount_fcfa, method, note })` — officer only. Répartit entre membres actifs (equal ou pro-rata contributions). Débite wallet coop, crédite chaque membre, insère `coop_distributions` + `coop_distribution_shares`.
- `exportCoopLedgerCsv({ coop_id, from, to })` — retourne rows sérialisées pour téléchargement.
- Retrait MoMo : réutiliser `requestPayout` existant (déjà multi-wallet).

### `src/lib/cms.functions.ts` (nouveau) — CMS transversal admin
Centralise les actions admin pour chaque module (déjà éparpillées) :
- **Listings** : `adminListListings`, `adminToggleListing(active)`, `adminDeleteListing`, `adminModerateListing(reason)`.
- **Coops** : `adminListCoops`, `adminToggleCoop(active)`, `adminSetCoopOwner`.
- **Formations** : `adminListTrainings`, `adminUpsertTraining`, `adminDeleteTraining`, `adminTogglePublished`.
- **Jobs** : `adminListJobs`, `adminUpsertJob`, `adminCloseJob`, `adminDeleteJob`.
- **Prix marché** : `adminUpsertMarketPrice`, `adminDeleteMarketPrice`, `adminImportPricesCsv`.
- **Alertes climat** : `adminUpsertAlert`, `adminDeleteAlert`, `adminToggleAlertPublished`.
Chaque fonction utilise `requireSupabaseAuth` + `has_role(admin)` guard, jamais `supabaseAdmin` pour du CRUD normal.

## 3. UI

### `/cooperatives/$id` (refonte)
Vue publique existante + nouveaux onglets si visiteur = membre/officer/admin :
- **Vue d'ensemble** (déjà) — profil coop + demande d'adhésion.
- **Membres** (officer/admin) — tableau, rôles éditables, retrait, invitations, file des demandes.
- **Portefeuille** (membre) — solde coop, historique, bouton "Cotiser" (membre), "Retrait MoMo" (officer), "Distribuer aux membres" (officer), export CSV, mini-graphe entrées/sorties 30 j.
- **Journal des distributions** — historique des campagnes de répartition avec parts par membre.

Composants dédiés dans `src/components/coop/` (members-panel, wallet-panel, distribution-dialog).

### `/cms` — CMS admin global (refonte)
Actuellement quasi-vide. Devient console CMS avec sidebar de modules :
- Sections : **Annonces**, **Coopératives**, **Formations**, **Emplois**, **Prix marché**, **Alertes climat**.
- Chaque section : recherche + filtres, tableau, actions inline (éditer, publier/dépublier, supprimer), formulaire modal upsert.
- Accès : `roles=['admin']` (le route existant est déjà admin-only).
- Le menu déroulant Admin du header pointe déjà vers `/cms` → rien à changer côté nav.

### `/admin` (petits ajouts)
- Tab "Coopératives" : bouton "Voir portefeuille" qui ouvre le panel wallet coop en overlay (réutilise composant).

## 4. Détails techniques

**Répartition proportionnelle** : `share_i = round(total * contribution_i / sum(contributions))`. Le reste d'arrondi est absorbé par le président (dernier membre listé). Si `method=equal` : `share = floor(total / n)` puis reste au président.

**Protection dernier président** : refus si `updateMemberRole` ou `removeMember` laisserait la coop sans président et que la coop n'a pas d'`owner_id` distinct.

**Notifications** : chaque action (invitation, changement de rôle, retrait, cotisation reçue, distribution reçue) → `notifications` insert pour la personne concernée + trigger existants pour join_request.

**Realtime** : opt-in `coop_contributions`, `coop_distributions` à `supabase_realtime` pour rafraîchir la page coop.

## Livrables

- 1 migration DB (enum, colonnes, 3 tables, fonctions, RLS, GRANTs, realtime).
- 3 fichiers `.functions.ts` : `coop-members`, `coop-wallet`, `cms`.
- Refonte `src/routes/cooperatives.$id.tsx` + composants `src/components/coop/*`.
- Refonte `src/routes/cms.tsx` avec sections par module.
- Aucun changement des routes existantes hors `cms.tsx`, `cooperatives.$id.tsx`, ajout mineur `admin.tsx`.

## Hors périmètre (à confirmer si nécessaire ensuite)

- Élection démocratique des officers (vote membres) — pour l'instant nomination directe par officer existant.
- Documents/statuts PDF de la coop.
- Réconciliation MoMo automatique des cotisations (utilise le flux wallet existant, pas de nouvel endpoint NotchPay).
