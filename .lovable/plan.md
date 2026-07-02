# AgroConnect V5 alignment + missing modules

Goal: bring the current app to the visual and functional level of `AgroConnect_V5-2.html`, and fill the gaps between the current dashboards and the features described in the Note de Concept + Fiche technique.

## Scope

### 1. Visual system — match V5

- Mobile-first shell: 430px max-width canvas, dark forest top bar, bottom nav on mobile.
- Design tokens in `src/styles.css` (already forest/leaf/cream/gold — refine to exact V5 hex: forest #0D2B1A, deep #1A3A2A, green #2D6A4F, leaf #52B788, pale #D8F3DC, gold #C9A227, amber #D4812E, cream #F4F0E6, sand #EDE8D5, ink #1C2E20, muted #5A6E5A, border #D0DFCC, clim #0D4F6E).
- Shared UI primitives styled to V5: Button (primary/gold/ghost/outline/clim/danger + xs/sm/md/lg), Card, Badge, Stars, PBar, Trend, Inp, Sel, TopBar, BottomNav.
- Landing (public `/`) reworked into the V5 hero + role-picker + slogan.
- Auth screen restyled to V5 (login/signup with country + region + phone prefix) without email confirm.

### 2. New feature modules (all mapped to docs)


| Route                    | Purpose                                                            | Primary roles                    |
| ------------------------ | ------------------------------------------------------------------ | -------------------------------- |
| `/agribot`               | AI advisor chat (Lovable AI) with role/region context              | all                              |
| `/climat`                | Climate alerts feed + weekly forecast + actionable advice          | farmer, cooperative              |
| `/suivi`                 | Producer tracking / points focaux dashboard                        | cooperative, admin               |
| `/prix`                  | Live market prices per product / region with trend                 | all                              |
| `/formations` (upgrade)  | Modules with chapters, progress, quiz completion, certificate      | all (esp. farmer)                |
| `/credit`                | Agri-financing simulator + application form + status               | farmer, transformer              |
| `/marketplace` (upgrade) | V5 marketplace grid with search/filter/category chips              | customer, all                    |
| `/publish`               | Producer publish-listing flow (V5 step form) viewable to all users | farmer, cooperative, transformer |
| `/more`                  | Menu hub grouping secondary modules for mobile bottom nav          | all                              |


Existing routes kept and restyled: `/dashboard`, `/cooperatives`, `/cart`, `/orders`, `/listings/$id`, `/notifications`, `/jobs`, `/alerts` (folded into `/climat`), `/profil`, admin tab inside `/dashboard`.

### 3. Role-aware dashboards

Every role gets its own tab content in `/dashboard`:

- **Producteur (farmer)**: today's climate alert, market prices for their crops, active listings, orders received, next training, AgriBot shortcut.
- **Coopérative admin**: members count, join requests, aggregated production, points focaux, shipments to schedule, credit programs.
- **Transformateur**: incoming batches, processing pipeline, finished-goods listings, shipments out.
- **Transporteur**: assigned shipments, route list, delivery status toggles, earnings.
- **Client (customer)**: recent orders, saved producers, cart, reviews to write.
- **Super Admin**: user search + role matrix (already built) + platform KPIs, climate alert broadcaster, training/job moderation.

### 4. Database additions

New migration adds only what the modules need (grants + RLS included):

- `market_prices` (product, region, unit, price_fcfa, trend, recorded_at)
- `agri_courses` extends `training_modules` with `chapters jsonb`, `quiz jsonb`, `certificate_issued_at` on `training_enrollments`
- `credit_applications` (user_id, amount_fcfa, purpose, term_months, status, decision_note)
- `agribot_conversations` + `agribot_messages` (user_id, role_snapshot, region, content)
- `focal_points` (user_id, region, cooperative_id, assigned_producers int)

Existing tables (`shipments`, `processing_batches`, `climate_alerts`, `jobs`, `training_*`) stay; wire them into UI.

### 5. AgriBot backend

Server function `agribot.functions.ts` calls Lovable AI Gateway (`google/gemini-2.5-flash`) with a system prompt seeded from user role + region + country (mirrors V5's AGRIBOT_SYSTEM). Persists conversation to `agribot_messages`. Uses `requireSupabaseAuth`.

### 6. i18n groundwork

Language switcher (FR default, EN) stored on `profiles.language`. Strings kept in `src/i18n/{fr,en}.ts`. Not full translation coverage this pass — only headers, nav, dashboard tiles.

## Technical notes

- Tailwind v4 tokens in `src/styles.css` under `@theme inline`, mapped from `:root` OKLCH values so shadcn keeps working.
- Fraunces + DM Sans loaded via `<link>` in `src/routes/__root.tsx` head (never `@import` in CSS).
- Mobile canvas: root layout wraps `<Outlet />` in a 430px centered column with sticky TopBar and conditional BottomNav (hidden on `/auth`).
- All new server functions live in `src/lib/*.functions.ts`; AgriBot streams via SSE from `/api/public/agribot-stream` with a signed nonce, or (simpler) non-streamed `createServerFn` — will use non-streamed for reliability.
- Every new `public` table gets `GRANT` + RLS + policies scoped by `auth.uid()` and `has_role`.
- Type generation runs after migration approval; UI code that reads new tables is written after.

## Delivery order

1. Migration for new tables (approval gate).
2. Design tokens + shared primitives + shell layout.
3. Restyle Landing / Auth / Marketplace / Cart / Orders / Cooperatives / Notifications.
4. New modules: Climat, Prix, Suivi, Publish, Credit, Formations upgrade, More.
5. AgriBot server function + chat UI.
6. Dashboard tabs rebuilt per role.
7. i18n switcher + FR/EN strings for nav + dashboard.
8. Offline PWA sync.
9. Full EN translation of long-form content.
10. Payments (notchpay APIs) — checkout stays as order-record only.

##   

NB: Build the app as a mobile native app and also for desktop build side navbar. for mobile maintain bottom navbar