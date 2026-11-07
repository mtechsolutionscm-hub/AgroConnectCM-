import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { unitPriceFor } from "@/lib/pricing";
import { minimumOrderError } from "@/lib/order-minimum";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fcfa, fmtWeight, pickTierFee } from "@/lib/format";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { checkoutOrder } from "@/lib/checkout.functions";
import { Smartphone, Wallet, HandCoins, Truck, ShieldCheck, Scale, Store } from "lucide-react";

import { RoleGuard } from "@/components/role-guard";

export const Route = createFileRoute("/checkout")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Paiement — AgroConnect" }, { name: "description", content: "Vérifiez votre commande et payez en sécurité sur AgroConnect." }, { property: "og:title", content: "Paiement — AgroConnect" }, { property: "og:description", content: "Récapitulatif et paiement sécurisé de votre commande." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <RoleGuard allow="buyers"><CheckoutPage /></RoleGuard>,
});

function CheckoutPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const checkoutFn = useServerFn(checkoutOrder);

  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [method, setMethod] = useState<"momo" | "wallet">("momo");
  const [channel, setChannel] = useState<"cm.mtn" | "cm.orange">("cm.mtn");
  const [phone, setPhone] = useState("");
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [serviceType, setServiceType] = useState<"urban" | "interurban">("urban");
  const [agencyId, setAgencyId] = useState<string>("");


  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: cart = [] } = useQuery({
    queryKey: ["cart-checkout", user?.id],
    enabled: !!user,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15_000,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.from("cart_items")
        .select("id, quantity, listing_id, listings(id, title, price_cfa, price_tiers, min_order_qty, region, seller_id, cooperative_id, weight_kg)")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });
  const subtotal = useMemo(
    () => cart.reduce((s, c) => s + c.quantity * unitPriceFor(c.listings, c.quantity), 0),
    [cart],
  );
  const totalWeight = useMemo(
    () => cart.reduce((s, c) => s + c.quantity * Number(c.listings?.weight_kg ?? 1), 0),
    [cart],
  );

  // Fetch active agencies' fee tiers to compute the cheapest quote client-side.
  // The server re-computes and enforces the same rule at order creation time.
  // Fetch active agencies (with service_type) so buyer can pick urban / interurban.
  const { data: agencies = [] } = useQuery({
    queryKey: ["active-agencies-quote"],
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("id, name, base_fee_fcfa, fee_tiers, region, service_type, phone")
        .eq("is_active", true);
      return (data ?? []) as any[];
    },
  });
  const filteredAgencies = useMemo(() => {
    return agencies
      .filter((a: any) => a.service_type === serviceType || a.service_type === "both")
      .map((a: any) => ({
        ...a,
        fee: pickTierFee(a.fee_tiers, totalWeight) ?? Number(a.base_fee_fcfa ?? 0),
      }))
      .sort((x: any, y: any) => x.fee - y.fee);
  }, [agencies, serviceType, totalWeight]);
  // Auto-select cheapest match when list changes
  useEffect(() => {
    if (fulfillment !== "delivery") return;
    if (filteredAgencies.length === 0) { setAgencyId(""); return; }
    if (!filteredAgencies.some((a: any) => a.id === agencyId)) {
      setAgencyId(filteredAgencies[0].id);
    }
  }, [filteredAgencies, fulfillment, agencyId]);
  const selectedAgency = filteredAgencies.find((a: any) => a.id === agencyId);
  const deliveryFee = fulfillment === "pickup" ? 0 : (selectedAgency?.fee ?? 0);
  const grandTotal = subtotal + deliveryFee;
  const quantityError = minimumOrderError(cart);

  const { data: wallet } = useQuery({
    queryKey: ["wallet-general", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("wallets").select("balance_fcfa")
        .eq("owner_kind","user").eq("owner_id",user!.id).eq("kind","general").single();
      return data;
    },
  });

  const mut = useMutation({
    mutationFn: async () => {
      if (quantityError) throw new Error(quantityError);
      if (fulfillment === "delivery" && address.trim().length < 3) {
        throw new Error("Adresse de livraison requise");
      }
      if (method === "momo" && phone.replace(/\s+/g, "").length < 8) {
        throw new Error("Numéro Mobile Money requis (8 chiffres min.)");
      }
      if (fulfillment === "delivery" && !agencyId) {
        throw new Error("Choisissez une agence de livraison.");
      }
      return checkoutFn({ data: {
        address: fulfillment === "pickup" ? "Retrait sur place chez le vendeur" : address.trim(),
        notes: notes || undefined,
        payment_method: method,
        fulfillment_mode: fulfillment,
        delivery_agency_id: fulfillment === "delivery" ? agencyId : undefined,
        delivery_service_type: fulfillment === "delivery" ? serviceType : undefined,
        momo_channel: method === "momo" ? channel : undefined,
        momo_phone: method === "momo" ? phone : undefined,
      }});


    },
    onSuccess: (res) => {
      if (res.status === "momo_pending") {
        toast.success("Confirmez la demande sur votre téléphone (USSD).");
      } else {
        toast.success("Commande payée depuis votre portefeuille.");
      }
      // Reçu : téléchargement PDF automatique dès que le paiement est confirmé.
      if (typeof window !== "undefined") {
        sessionStorage.setItem(`agc-autodl-${res.order_id}`, "1");
      }
      nav({
        to: "/orders/$id",
        params: { id: res.order_id },
        hash: res.status === "momo_pending" ? "print" : "download",
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!user) return null;

  if (cart.length === 0) {
    return (
      <div className="container-app py-16 text-center">
        <p className="mb-4 text-muted-foreground">Panier vide.</p>
        <Button asChild><Link to="/">Découvrir le marché</Link></Button>
      </div>
    );
  }

  return (
    <div className="container-app py-8">
      <h1 className="mb-6 font-display text-3xl font-bold">Paiement</h1>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Mode de récupération</h2>
            <RadioGroup value={fulfillment} onValueChange={(v) => setFulfillment(v as any)} className="grid gap-2 sm:grid-cols-2">
              <Label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-accent/50 data-[state=on]:border-primary">
                <RadioGroupItem value="delivery" />
                <Truck className="mt-0.5 h-5 w-5 text-primary" />
                <div className="flex-1">
                  <p className="font-medium">Livraison à domicile</p>
                  <p className="text-xs text-muted-foreground">Un transporteur récupère et livre à votre adresse.</p>
                </div>
              </Label>
              <Label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-accent/50 data-[state=on]:border-primary">
                <RadioGroupItem value="pickup" />
                <Store className="mt-0.5 h-5 w-5 text-primary" />
                <div className="flex-1">
                  <p className="font-medium">Retrait sur place</p>
                  <p className="text-xs text-muted-foreground">Aucun frais — vous récupérez la commande auprès du vendeur.</p>
                </div>
              </Label>
            </RadioGroup>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 font-semibold">{fulfillment === "pickup" ? "Retrait sur place" : "Adresse de livraison"}</h2>
            <div className="space-y-3">
              {fulfillment === "delivery" && (
                <div>
                  <Label>Adresse de livraison *</Label>
                  <Input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Quartier, ville, repère"
                  />
                </div>
              )}
              <div>
                <Label>Instructions (optionnel)</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </div>

              {fulfillment === "delivery" ? (
                <div className="space-y-3">
                  <div>
                    <Label>Type de livraison</Label>
                    <RadioGroup value={serviceType} onValueChange={(v) => setServiceType(v as any)} className="mt-1 grid gap-2 sm:grid-cols-2">
                      <Label className="flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm hover:bg-accent/50">
                        <RadioGroupItem value="urban" />
                        <span>Urbaine <span className="text-xs text-muted-foreground">(même ville)</span></span>
                      </Label>
                      <Label className="flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm hover:bg-accent/50">
                        <RadioGroupItem value="interurban" />
                        <span>Interurbaine <span className="text-xs text-muted-foreground">(entre villes)</span></span>
                      </Label>
                    </RadioGroup>
                  </div>

                  <div>
                    <Label>Agence de livraison *</Label>
                    {filteredAgencies.length === 0 ? (
                      <p className="mt-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
                        Aucune agence {serviceType === "urban" ? "urbaine" : "interurbaine"} disponible pour l'instant. Essayez l'autre type ou choisissez « Retrait sur place ».
                      </p>
                    ) : (
                      <Select value={agencyId} onValueChange={setAgencyId}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Choisir une agence" /></SelectTrigger>
                        <SelectContent>
                          {filteredAgencies.map((a: any) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.name} — {fcfa(a.fee)}{a.region ? ` · ${a.region}` : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  <div className="rounded-lg border bg-muted/30 p-3 text-xs">
                    <div className="mb-1 flex items-center gap-2 font-semibold">
                      <Scale className="h-4 w-4 text-primary" />
                      Poids estimé : {fmtWeight(totalWeight)}
                    </div>
                    <p className="text-muted-foreground">
                      Tarif calculé selon la grille de l'agence (base + paliers de poids).
                      {selectedAgency ? <> Frais retenus : <strong>{fcfa(deliveryFee)}</strong>.</> : null}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800">
                  Retrait sur place : <strong>0 FCFA</strong> de livraison. Le vendeur vous contactera pour convenir du lieu et de l'heure de remise.
                </div>
              )}
            </div>
          </Card>


          <Card className="p-5">
            <h2 className="mb-3 font-semibold">Méthode de paiement</h2>
            <RadioGroup value={method} onValueChange={(v) => setMethod(v as any)} className="space-y-2">
              <Label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-accent/50">
                <RadioGroupItem value="momo" />
                <Smartphone className="h-5 w-5 text-primary" />
                <div className="flex-1">
                  <p className="font-medium">Mobile Money (USSD)</p>
                  <p className="text-xs text-muted-foreground">Vous recevez une invite USSD sur votre téléphone.</p>
                </div>
              </Label>
              <Label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-accent/50">
                <RadioGroupItem value="wallet" />
                <Wallet className="h-5 w-5 text-primary" />
                <div className="flex-1">
                  <p className="font-medium">Portefeuille AgroConnect</p>
                  <p className="text-xs text-muted-foreground">
                    Solde : {fcfa(Number(wallet?.balance_fcfa ?? 0))}
                  </p>
                </div>
              </Label>
              <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                Politique AgroConnect : une commande n'est validée qu'après confirmation du paiement.
                Le paiement à la livraison en espèces n'est plus proposé.
              </p>

            </RadioGroup>

            {method === "momo" && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Opérateur</Label>
                  <Select value={channel} onValueChange={(v) => setChannel(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cm.mtn">MTN Mobile Money</SelectItem>
                      <SelectItem value="cm.orange">Orange Money</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Numéro</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2376XXXXXXXX" />
                </div>
              </div>
            )}
          </Card>

          <Card className="border-primary/30 bg-primary/5 p-5">
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h2 className="font-semibold">Code de livraison</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Un code sécurisé à 8 chiffres sera généré automatiquement après le paiement.
              Il apparaîtra dans le détail de votre commande — communiquez-le à l'agent
              uniquement au moment de la remise pour débloquer le paiement au vendeur.
            </p>
          </Card>

        </div>

        <Card className="h-fit p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Récapitulatif</h2>
          <ul className="mb-3 divide-y text-sm">
            {cart.map((c) => (
              <li key={c.id} className="flex justify-between gap-2 py-2">
                <span className="truncate">{c.listings?.title} × {c.quantity}</span>
                <span className="shrink-0 font-medium">{fcfa(c.quantity * unitPriceFor(c.listings, c.quantity))}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 border-t pt-3 text-sm">
            <Row label="Sous-total" value={fcfa(subtotal)} />
            <Row label={fulfillment === "pickup" ? "Retrait sur place" : `Livraison (${fmtWeight(totalWeight)})`} value={fulfillment === "pickup" ? "Gratuit" : (deliveryFee ? fcfa(deliveryFee) : "—")} />
            <div className="mt-2 flex items-center justify-between border-t pt-2">
              <span className="font-semibold">Total</span>
              <span className="font-display text-xl font-bold">{fcfa(grandTotal)}</span>
            </div>
          </div>

          <Badge className="mt-3 flex items-center gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <Truck className="h-3 w-3" /> Escrow : le vendeur est payé après votre confirmation
          </Badge>

          {subtotal < 1000 && (
            <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
              Montant minimum de commande : <strong>1 000 FCFA</strong>. Ajoutez plus d'articles pour continuer.
            </p>
          )}

          {quantityError && <div role="alert" className="mt-3 text-sm text-destructive"><p>{quantityError}</p><Link to="/cart" className="underline">Modifier les quantités</Link></div>}
          <Button className="mt-4 w-full" size="lg"
            onClick={() => mut.mutate()} disabled={mut.isPending || subtotal < 1000 || !!quantityError}>
            {mut.isPending ? "Traitement…" : "Confirmer et payer"}
          </Button>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

