## Goal

Buyers can order without pre-loading their wallet. Money flows through a
transparent escrow: platform + cooperative are paid immediately when the
buyer pays, seller and delivery agent are paid only after the delivery is
confirmed by BOTH the buyer and the delivery agent. Buyers earn points on
every completed order, redeemable to wallet credit.

## Actors

- **Buyer** — places order, pays (Mobile Money / wallet / COD), signs
delivery on reception.
- **Seller** — farmer / transformer / cooperative listing goods.
- **Delivery Agency** (transporter role) — accepts a delivery assignment,
signs the pickup + delivery.
- **Cooperative** — receives a configured commission % when its member is
the seller.
- **Platform** — takes 5% commission on every order, always.

## Money split (paid order = 100%)

```text
Buyer pays 100%
├─ Platform commission  →  7%       (immediate, platform_wallet)
├─ Cooperative share    →  3%       (immediate, coop wallet — if seller has coop)
├─ Delivery fee         →  added in checkout amount depending on qtty and destination(will be placed by admin during delivery agency signs up) FCFA   (held in escrow, paid on delivery confirmed)
└─ Seller net           →  rest     (held in escrow, paid on delivery confirmed)
```

`3` is stored per cooperative (`commission_pct`, default 0). `D` is chosen  
by the admin during delivery agency sign up and delivery agencies are from the available list during buying.

## Order lifecycle

```text
pending_payment → paid → shipped → delivered_by_agent
                                 ↘
                                   delivered_confirmed → settled
                                 ↗
                                   (buyer signs)
canceled / refunded at any pre-shipped state
```

- **paid**: NotchPay webhook confirmed OR buyer chose COD and seller accepted.
Platform + coop shares released immediately. Buyer earns pending points.
- **delivered_by_agent**: delivery agent taps "Livré", signs (name + PIN).
- **delivered_confirmed**: buyer taps "Reçu", signs(pin). Escrow releases: seller  
net → seller sales wallet; delivery fee → agency sales wallet; buyer  
points move from `pending` to `available`.
- **settled**: terminal.

For POD: buyer pays in platform to agent on delivery. Agent's "Livré+cash-collected"  
signature is the paid trigger and commissions are. Platform and coop commissions are then debited  
from the seller's sales wallet at settlement (seller received cash off-platform,  
platform still gets its cut).

## Schema changes (new migration)

New tables (all with GRANTs + RLS):

- `platform_settings` — singleton row: `platform_commission_pct` (5),
`points_rate_pct` (1 = 1 point per 100 FCFA spent).
- `delivery_agencies` — id, name, owner_id (transporter), zone, base_fee,
per_km_fee, active, phone.
- `order_escrow` — one row per order: order_id, subtotal, platform_fee,
coop_fee, delivery_fee, seller_net, coop_id, agency_id, status
(`held`/`released`/`refunded`), released_at.
- `order_signatures` — order_id, role (`agent`/`buyer`), signer_id,
signed_at, pin_hash (short 4-digit PIN typed on device), notes.
- `point_ledger` — user_id, order_id, direction (`earn`/`redeem`),
points, status (`pending`/`available`/`used`), created_at.

Extend existing:

- `cooperatives.commission_pct` (numeric, default 0).
- `orders.status` — add `pending_payment`, `paid`, `shipped`,
`delivered_by_agent`, `delivered_confirmed`, `settled`, `refunded`.
- `orders.payment_method` (`momo`/`wallet`/`cod`), `orders.delivery_agency_id`,
`orders.delivery_fee_fcfa`.
- `wallets` — allow `owner_kind = 'platform'` and seed one platform wallet.

Money always flows through `wallet_transactions` inserts so the existing
balance trigger stays the single source of truth. A settlement RPC
(`settle_order(order_id uuid)`) does the multi-row insert atomically and is
called from a `SECURITY DEFINER` function triggered when both signatures
exist.

## Checkout flow (buyer UI)

1. Cart → **Checkout** page.
2. Choose delivery agency from filtered `delivery_agencies` (by zone). Fee
  auto-computed and shown.
3. Choose payment method:
  - **Mobile Money** — reuse the existing `chargeNotchpayTopup` pattern but
   target a `charge_order` server fn that credits the platform holding
   wallet directly and inserts the split rows on webhook confirmation.
  - **Wallet** — server fn checks balance ≥ total, moves funds atomically.
  - **Pay on delivery** — order goes to `pending_payment` until agent  
  signs payment-received.
4. Show USSD spinner or wallet confirmation, then order tracking page.

## Delivery confirmation UI

- Agent-side page `/deliveries/$orderId` → "Marquer livré" opens a modal
asking a 4-digit PIN (stored hashed on agent's `profiles` row on first
use).
- Buyer-side `/orders/$orderId` → "Confirmer réception" with same or predefined pin during order or PIN  
modal.
- When both signatures land, DB trigger calls `settle_order`.

## Points

1% to 3% of purchase

- On order paid: insert `point_ledger` row `earn`/`pending`, points =
round(total × `points_rate_pct` / 100).
- On `delivered_confirmed`: flip to `available`.
- On refund: delete or set to `void`.
- Redeem action on `/wallet` → "Convertir X points" inserts an `earn`/`used`
ledger entry + a `topup` wallet_transactions credit to the buyer's general
wallet. 100 pts = 100 FCFA (1:1 with `points_rate_pct=1` → effectively 1%
cashback).

## Server functions to add (all in `src/lib/*.functions.ts`)

- `checkoutOrder` — validates cart, computes fees, creates order + escrow
row + delivery assignment, dispatches to Mobile Money / wallet / COD path.
- `chargeOrderMomo` — like `chargeNotchpayTopup` but with `order_ref`; the
webhook route handles the split.
- `payOrderWithWallet` — atomic RPC call.
- `signDelivery` — role = `agent` | `buyer`, PIN check.
- `redeemPoints` — points → wallet credit.
- `listDeliveryAgencies` — public read-only (server publishable client).

## Webhook update

Extend `/api/public/notchpay-webhook` to recognize both `wallet topup` refs
(existing) and new `order` refs (`ord_...`). On order paid: mark order
`paid`, credit platform + coop wallets from escrow, insert pending points.

## Admin surface (existing admin pages)

- Platform commission editable in Settings.
- Coop owner can set their commission % on their coop page.
- Transporter dashboard gains "Mes livraisons" queue.

## Rollout order

1. Migration (schemas + `settle_order` function + platform wallet seed).
2. Types regen + server fns (`checkoutOrder`, `signDelivery`, `redeemPoints`).
3. Webhook extension + Notch order-charge path.
4. Checkout page + order-detail confirm-reception UI.
5. Transporter "Mes livraisons" page.
6. Wallet page: points balance card + redeem action.
7. Cooperative settings: commission_pct editor.
  Refund automation (manual admin action initially).
8. Dispute resolution UI (record only, resolve via admin).
9. Live driver tracking / geolocation.
10. SMS notifications (planned via app notifications).

