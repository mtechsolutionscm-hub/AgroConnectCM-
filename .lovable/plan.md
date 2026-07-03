# Payments, live delivery, uploads & real product photos

Four workstreams. Each is independent and can be reviewed on its own.

---

## 1. Payment webhook + 5-minute self-healing reconciler

**Problem.** Today only the live NotchPay webhook flips `wallet_transactions` from `pending` → `completed` and marks the order paid. If the webhook is delayed, mis-signed, or misses a call, the order gets stuck at `pending_payment` forever.

**Solution.**

- Extract the "finalize a NotchPay reference" logic (currently inlined in the webhook handler) into a shared helper `finalizeNotchpayReference(reference)` in a `.server.ts` module. Called by:
  - the existing `/api/public/notchpay-webhook` route (unchanged behaviour, verified signature),
  - a new **reconciler**.
- New public server route `POST /api/public/notchpay-reconcile` protected by `x-cron-secret: $CRON_SECRET` header:
  - Selects every `wallet_transactions` row where `provider = 'notchpay'`, `status = 'pending'`, and `created_at > now() - interval '7 days'`.
  - For each, calls `GET https://api.notchpay.co/payments/:trx_ref` and applies `finalizeNotchpayReference`.
  - Returns a JSON summary `{ checked, completed, failed, still_pending }`.
- Add a `pg_cron` job in a migration that hits this URL every 5 minutes using the stable preview/production URL from the platform.
- Add a manual **"Réconcilier les paiements"** button in the admin dashboard's Transactions tab, calling a `reconcileNotchpayNow` server fn (admin-only) that invokes the same helper for all pending refs — for immediate one-off reconciliation.
- Add `CRON_SECRET` via `add_secret`.

**Result.** Past pending transactions are picked up on the next 5-minute tick, and admins can force a sweep. Same finalize logic runs whether triggered by webhook, cron, or admin — commissions land, order status advances, buyer/seller/transporter/admin notifications all fire through the existing trigger `notify_order_status`.

---

## 2. Live delivery visibility — polish, no new plumbing

`delivery_locations` + realtime + `LiveDeliveryMap` + `useAgentTracker` are already wired. Buyer sees it on `/orders/$id`. This step just closes gaps:

- Render `LiveDeliveryMap` on `/orders/$id` for the buyer whenever the order status is `paid | shipped | delivered_by_agent` (currently mounted unconditionally — verify and make it status-aware with a friendly "in progress" copy).
- Add a compact `LiveDeliveryMap` under each active delivery in `/deliveries` (transporter view) so agents can see the position they're broadcasting.
- Add a "Voir la livraison en direct" link on the seller's and buyer`Commandes reçues` items in the dashboard, pointing to `/orders/$id`.

No schema, no new hook — reuses existing components.

---

## 3. Listing images: multi-upload (min 5, max 10, ≤ 5 MB each)

**Schema (migration).**

- Add `image_urls TEXT[] NOT NULL DEFAULT '{}'` to `public.listings`.
- CHECK constraint: when `is_active = true`, `array_length(image_urls, 1) BETWEEN 5 AND 10`.
- Backfill: rows with existing `image_url` get seeded into `image_urls` as a single element, and rows without either are left inactive.
- Keep `image_url` for now (marketplace fallback) and populate it with `image_urls[1]` via trigger for backward compatibility.

**Storage.**

- Create public bucket `listing-images` with 5 MB file-size limit and allowed MIME types `image/jpeg, image/jpg image/png, image/webp` via `supabase--storage_create_bucket`.
- RLS on `storage.objects` for that bucket: authenticated users can insert/update/delete objects under `{auth.uid()}/...`; public read.

**Upload component.**

- New `src/components/listing-image-uploader.tsx`:
  - Drag-and-drop + file picker, multi-select.
  - Client-side guards: rejects files > 5 MB, rejects non-image MIME, caps to 10 total.
  - Uploads to `listing-images/{userId}/{listingId-or-draft}/{uuid}.{ext}`, gets public URL, appends to `image_urls`.
  - Grid preview with reorder + delete.
  - Publish button disabled until `image_urls.length >= 5`.

**CMS wiring.**

- Replace the single "Image URL" text field in `ListingForm` with the uploader.
- Backend gating already provided by RLS (`seller_id = auth.uid()`), which limits create/update to the owner; existing CMS role-tab gating restricts UI access to producers/coops/transformers. Nothing to change there.

---

## 4. Real product photos everywhere — no emoji fallbacks

- Remove the 🌾 emoji placeholder from `src/routes/index.tsx` and `src/routes/listings.$id.tsx`; replace with a neutral bundled `placeholder-produce.jpg` (real photo of assorted produce, generated once and committed).
- Update demo seed (`src/lib/demo-seed.functions.ts`) so each of the 5 seeded listings has 5 real Unsplash photo URLs in `image_urls` matching the product (maïs, soja, riz, manioc, tomates).
- Marketplace card and detail page read from `image_urls[0]` first, falling back to `image_url`, then the placeholder photo.
- Add a small "photo carousel" component on the detail page to browse all `image_urls`.

---

## Technical details

- **Files created**
  - `src/lib/notchpay.server.ts` — `finalizeNotchpayReference(ref)` shared helper.
  - `src/lib/notchpay-admin.functions.ts` — `reconcileNotchpayNow` (admin) server fn.
  - `src/routes/api/public/notchpay-reconcile.ts` — cron endpoint.
  - `src/components/listing-image-uploader.tsx` — multi-image uploader.
  - `src/components/product-carousel.tsx` — detail-page carousel.
  - `src/assets/placeholder-produce.jpg` — real produce photo (generated once).
  - Two migrations: (a) `image_urls` column + trigger + CHECK, (b) `pg_cron` schedule for the reconciler.
- **Files edited**
  - `src/routes/api/public/notchpay-webhook.ts` — call shared helper.
  - `src/routes/cms.tsx` — swap Image URL input for uploader; require ≥5 images before publish.
  - `src/routes/index.tsx`, `src/routes/listings.$id.tsx` — use `image_urls[0]` and placeholder photo.
  - `src/routes/orders.$id.tsx`, `src/routes/deliveries.tsx`, `src/routes/dashboard.tsx` — status-aware live map + seller link.
  - `src/lib/demo-seed.functions.ts` — real image URLs on demo listings.
  - `src/routes/admin.tsx` — "Réconcilier les paiements" button in Transactions tab.
- **Secrets**
  - Request `CRON_SECRET` via `add_secret` (used to authenticate the pg_cron POST).
- **Tests**
  - Extend `src/components/role-access.test.ts` with a case asserting non-authorized roles cannot access CMS actions (already covered indirectly; add explicit assertion for the uploader-bearing route).
  - Add a small unit test for the client-side image guard (size/MIME/count).

- Migrating to signed URLs / private bucket — public bucket is fine for a marketplace and matches current UX.
- Replacing NotchPay reference format — reconciler works with today's `ord_*` / `wal_*` refs.
- Image compression on upload — client just rejects >5 MB; automatic resize/webp conversion is a separate enhancement.

&nbsp;