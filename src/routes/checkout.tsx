import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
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
import { fcfa } from "@/lib/format";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { checkoutOrder } from "@/lib/checkout.functions";
import { Smartphone, Wallet, HandCoins, Truck, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [{ title: "Paiement — AgroConnect" }] }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const checkoutFn = useServerFn(checkoutOrder);

  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [agencyId, setAgencyId] = useState("");
  const [method, setMethod] = useState<"momo" | "wallet" | "cod">("momo");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [channel, setChannel] = useState<"cm.mtn" | "cm.orange">("cm.mtn");
  const [phone, setPhone] = useState("");

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: cart = [] } = useQuery({
    queryKey: ["cart-checkout", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cart_items")
        .select("id, quantity, listing_id, listings(id, title, price_cfa, region, seller_id, cooperative_id)")
        .eq("user_id", user!.id);
      return (data ?? []) as any[];
    },
  });
  const subtotal = useMemo(
    () => cart.reduce((s, c) => s + c.quantity * (c.listings?.price_cfa ?? 0), 0),
    [cart],
  );
  const region = cart[0]?.listings?.region ?? null;

  const { data: agencies = [] } = useQuery({
    queryKey: ["agencies", region],
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("*").eq("is_active", true).order("base_fee_fcfa");
      return (data ?? []).filter((a: any) => !region || !a.region || a.region === region);
    },
  });
  const agency = agencies.find((a: any) => a.id === agencyId);
  const deliveryFee = Number(agency?.base_fee_fcfa ?? 0);
  const grandTotal = subtotal + deliveryFee;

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
      if (!address) throw new Error("Adresse de livraison requise");
      if (!agencyId) throw new Error("Choisissez une agence de livraison");
      if (!/^\d{4}$/.test(pin)) throw new Error("Le PIN doit contenir 4 chiffres");
      if (pin !== pin2) throw new Error("Les PIN ne correspondent pas");
      return checkoutFn({ data: {
        address, notes: notes || undefined, agency_id: agencyId,
        payment_method: method, buyer_pin: pin,
        momo_channel: method === "momo" ? channel : undefined,
        momo_phone: method === "momo" ? phone : undefined,
      }});
    },
    onSuccess: (res) => {
      if (res.status === "momo_pending") {
        toast.success("Confirmez la demande sur votre téléphone (USSD).");
      } else if (res.status === "cod_pending") {
        toast.success("Commande enregistrée. Vous paierez à la livraison.");
      } else {
        toast.success("Commande payée depuis votre portefeuille.");
      }
      nav({ to: "/orders/$id", params: { id: res.order_id } });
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
            <h2 className="mb-3 font-semibold">Livraison</h2>
            <div className="space-y-3">
              <div>
                <Label>Adresse *</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Quartier, ville" />
              </div>
              <div>
                <Label>Instructions (optionnel)</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
              </div>
              <div>
                <Label>Agence de livraison *</Label>
                <Select value={agencyId} onValueChange={setAgencyId}>
                  <SelectTrigger><SelectValue placeholder="Choisir une agence" /></SelectTrigger>
                  <SelectContent>
                    {agencies.length === 0 && <SelectItem disabled value="_none">Aucune agence disponible</SelectItem>}
                    {agencies.map((a: any) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name} — {fcfa(a.base_fee_fcfa)} {a.region ? `· ${a.region}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {agencies.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                    Aucune agence n'est encore enregistrée pour votre région. Contactez un administrateur pour en activer une.
                  </p>
                )}
              </div>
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
              <Label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-accent/50">
                <RadioGroupItem value="cod" />
                <HandCoins className="h-5 w-5 text-primary" />
                <div className="flex-1">
                  <p className="font-medium">Paiement à la livraison</p>
                  <p className="text-xs text-muted-foreground">Payez en espèces à l'agent lors de la livraison.</p>
                </div>
              </Label>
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

          <Card className="p-5">
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h2 className="font-semibold">Code de réception (4 chiffres)</h2>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              Vous devrez donner ce code à l'agent de livraison pour confirmer la réception.
              La commande n'est débloquée pour le vendeur qu'après cette confirmation.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>PIN</Label>
                <Input inputMode="numeric" maxLength={4} value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g,""))} placeholder="1234" />
              </div>
              <div>
                <Label>Confirmer PIN</Label>
                <Input inputMode="numeric" maxLength={4} value={pin2}
                  onChange={(e) => setPin2(e.target.value.replace(/\D/g,""))} placeholder="1234" />
              </div>
            </div>
          </Card>
        </div>

        <Card className="h-fit p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Récapitulatif</h2>
          <ul className="mb-3 divide-y text-sm">
            {cart.map((c) => (
              <li key={c.id} className="flex justify-between gap-2 py-2">
                <span className="truncate">{c.listings?.title} × {c.quantity}</span>
                <span className="shrink-0 font-medium">{fcfa(c.quantity * c.listings.price_cfa)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 border-t pt-3 text-sm">
            <Row label="Sous-total" value={fcfa(subtotal)} />
            <Row label="Livraison" value={deliveryFee ? fcfa(deliveryFee) : "—"} />
            <div className="mt-2 flex items-center justify-between border-t pt-2">
              <span className="font-semibold">Total</span>
              <span className="font-display text-xl font-bold">{fcfa(grandTotal)}</span>
            </div>
          </div>

          <Badge className="mt-3 flex items-center gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <Truck className="h-3 w-3" /> Escrow : le vendeur est payé après votre confirmation
          </Badge>

          <Button className="mt-4 w-full" size="lg"
            onClick={() => mut.mutate()} disabled={mut.isPending}>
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
