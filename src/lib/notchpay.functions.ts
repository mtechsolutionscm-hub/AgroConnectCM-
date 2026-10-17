import { notchpayFetch } from "@/lib/notchpay-fetch";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const NOTCHPAY_BASE = "https://api.notchpay.co";

const chargeSchema = z.object({
  wallet_id: z.string().uuid(),
  amount_fcfa: z.number().int().positive().max(10_000_000),
  channel: z.enum(["cm.mtn", "cm.orange"]),
  phone: z.string().min(8).max(20),
  description: z.string().max(200).optional(),
});

/**
 * Direct-charge Mobile Money top-up.
 * 1. Initialize a NotchPay payment.
 * 2. Complete it server-side with channel + phone → NotchPay pushes a USSD
 *    prompt to the user's SIM. No browser redirect.
 * 3. Insert a pending wallet_transactions row; the webhook flips it to
 *    completed and the balance trigger credits the wallet.
 */
export const chargeNotchpayTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => chargeSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: allowed, error: rpcErr } = await supabase.rpc("can_access_wallet", {
      _user: userId,
      _wallet: data.wallet_id,
    });
    if (rpcErr) throw new Error(rpcErr.message);
    if (!allowed) throw new Error("Portefeuille inaccessible");

    // APAY first (wallet top-ups); NotchPay direct stays as fallback.
    const apay = await import("@/lib/apay.server");
    if (apay.apayConfigured()) {
      const reference = `wal_${data.wallet_id.slice(0, 8)}_${Date.now()}`;
      const phone = data.phone.replace(/\s+/g, "");
      const { error: insErr } = await supabase.from("wallet_transactions").insert({
        wallet_id: data.wallet_id, direction: "credit", amount_fcfa: data.amount_fcfa,
        category: "topup", status: "pending", description: data.description ?? "Recharge Mobile Money",
        provider: "apay", provider_ref: reference, metadata: { channel: data.channel, phone }, created_by: userId,
      });
      if (insErr) throw new Error(insErr.message);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const r = await apay.apayCollect({
        amount: data.amount_fcfa, phone: phone.startsWith("+") ? phone : `+237${phone.replace(/^237/, "")}`,
        channel: apay.apayChannel(data.channel), reference, description: "Recharge portefeuille AgroConnect",
      });
      if (!r.ok) {
        await supabaseAdmin.from("wallet_transactions")
          .update({ status: "failed", metadata: { channel: data.channel, phone, error: r.data?.error ?? r.status } })
          .eq("provider", "apay").eq("provider_ref", reference);
        throw new Error(`Recharge refusée (${r.data?.error?.code ?? r.status}). Aucun montant débité.`);
      }
      await supabaseAdmin.from("wallet_transactions")
        .update({ metadata: { channel: data.channel, phone, apay_ref: r.data?.reference ?? reference } })
        .eq("provider", "apay").eq("provider_ref", reference);
      return { reference, trx_ref: r.data?.reference ?? reference, status: "pending",
        message: r.data?.customer_instruction ?? "Confirmez la demande sur votre téléphone." };
    }

    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");

    const reference = `wal_${data.wallet_id}_${Date.now()}`;
    const phone = data.phone.replace(/\s+/g, "");

    // 1. Insert pending row FIRST so the webhook can always match on provider_ref.
    await supabase.from("wallet_transactions").insert({
      wallet_id: data.wallet_id,
      direction: "credit",
      amount_fcfa: data.amount_fcfa,
      category: "topup",
      status: "pending",
      description: data.description ?? "Recharge Mobile Money",
      provider: "notchpay",
      provider_ref: reference,
      metadata: { channel: data.channel, phone },
      created_by: userId,
    });

    // 2. Initialize
    const initRes = await notchpayFetch(`/payments/initialize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: publicKey,
        "X-Grant": secretKey,
      },
      body: JSON.stringify({
        amount: data.amount_fcfa,
        currency: "XAF",
        description: data.description ?? "Recharge portefeuille AgroConnect",
        reference,
        customer: { email: `${userId}@wallet.agroconnect`, phone },
      }),
    });
    const initJson: any = await initRes.json().catch(() => ({}));
    if (!initRes.ok || !initJson?.transaction?.reference) {
      await supabase
        .from("wallet_transactions")
        .update({ status: "failed", metadata: { channel: data.channel, phone, init_error: initJson } })
        .eq("provider", "notchpay")
        .eq("provider_ref", reference);
      throw new Error(initJson?.message || `Échec initialisation (${initRes.status})`);
    }
    const trxRef: string = initJson.transaction.reference;

    // 3. Attach trx_ref for status polling
    await supabase
      .from("wallet_transactions")
      .update({ metadata: { trx_ref: trxRef, channel: data.channel, phone } })
      .eq("provider", "notchpay")
      .eq("provider_ref", reference);

    // 4. Complete → triggers USSD push on the customer's phone
    const chargeRes = await notchpayFetch(`/payments/${trxRef}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: publicKey,
        "X-Grant": secretKey,
      },
      body: JSON.stringify({
        channel: data.channel,
        data: { phone },
      }),
    });
    const chargeJson: any = await chargeRes.json().catch(() => ({}));
    if (!chargeRes.ok) {
      await supabase
        .from("wallet_transactions")
        .update({ status: "failed", metadata: { error: chargeJson } })
        .eq("provider", "notchpay")
        .eq("provider_ref", reference);
      throw new Error(chargeJson?.message || `Échec du paiement (${chargeRes.status})`);
    }


    return {
      reference,
      trx_ref: trxRef,
      status: (chargeJson?.status || "pending") as string,
      message: (chargeJson?.message || "Confirmez la demande sur votre téléphone.") as string,
    };
  });
