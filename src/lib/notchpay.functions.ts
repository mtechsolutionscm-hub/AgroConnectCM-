import { createServerFn } from "@tanstack/react-start";
import { getRequestHost } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const NOTCHPAY_BASE = "https://api.notchpay.co";

const initSchema = z.object({
  wallet_id: z.string().uuid(),
  amount_fcfa: z.number().int().positive().max(10_000_000),
  description: z.string().max(200).optional(),
});

export const initNotchpayTopup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => initSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verify caller can credit this wallet
    const { data: allowed, error: rpcErr } = await supabase.rpc("can_access_wallet", {
      _user: userId,
      _wallet: data.wallet_id,
    });
    if (rpcErr) throw new Error(rpcErr.message);
    if (!allowed) throw new Error("Portefeuille inaccessible");

    const publicKey = process.env.NOTCHPAY_PUBLIC_KEY;
    const secretKey = process.env.NOTCHPAY_SECRET_KEY;
    if (!publicKey || !secretKey) throw new Error("NotchPay non configuré");

    const host = getRequestHost();
    const origin = `https://${host}`;
    const reference = `wal_${data.wallet_id}_${Date.now()}`;

    const body = {
      amount: data.amount_fcfa,
      currency: "XAF",
      description: data.description ?? "Recharge portefeuille AgroConnect",
      reference,
      callback: `${origin}/wallet?topup=${reference}`,
      customer: { email: `${userId}@wallet.agroconnect` },
    };

    const res = await fetch(`${NOTCHPAY_BASE}/payments/initialize`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: publicKey,
        "X-Grant": secretKey,
      },
      body: JSON.stringify(body),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || !json?.authorization_url) {
      throw new Error(json?.message || `Échec NotchPay (${res.status})`);
    }

    // Record a pending topup for traceability (webhook flips to completed)
    await supabase.from("wallet_transactions").insert({
      wallet_id: data.wallet_id,
      direction: "credit",
      amount_fcfa: data.amount_fcfa,
      category: "topup",
      status: "pending",
      description: data.description ?? "Recharge NotchPay",
      provider: "notchpay",
      provider_ref: reference,
      metadata: { authorization_url: json.authorization_url, trx_ref: json.transaction?.reference },
      created_by: userId,
    });

    return {
      authorization_url: json.authorization_url as string,
      reference,
    };
  });
