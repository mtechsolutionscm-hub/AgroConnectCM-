import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LifeBuoy, Mail, MessageCircle, Phone } from "lucide-react";

const SUPPORT_EMAIL = "support@agroconnectcm.com";
const SUPPORT_WHATSAPP = "237670704770"; // +237 6 70 70 47 70

export const Route = createFileRoute("/support")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Support — AgroConnect" },
      { name: "description", content: "Contactez l'équipe AgroConnect par email ou WhatsApp pour toute question ou assistance." },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [orderId, setOrderId] = useState("");

  const buildText = () => {
    const lines = [
      name && `Bonjour, je suis ${name}.`,
      subject && `Objet : ${subject}`,
      orderId && `Commande : ${orderId}`,
      message,
    ].filter(Boolean);
    return lines.join("\n");
  };

  const waHref = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(buildText() || "Bonjour AgroConnect, j'ai besoin d'aide.")}`;
  const mailHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject || "Demande d'assistance")}&body=${encodeURIComponent(buildText())}`;

  return (
    <div className="container-app py-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary">
            <LifeBuoy className="h-7 w-7" />
          </div>
          <h1 className="font-display text-3xl font-bold">Nous contacter</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Notre équipe vous répond du lundi au samedi, de 8h à 18h (heure du Cameroun).
          </p>
        </header>

        <div className="mb-8 grid gap-4 md:grid-cols-2">
          <a href={`mailto:${SUPPORT_EMAIL}`} className="group">
            <Card className="flex h-full items-start gap-3 p-5 transition hover:border-primary hover:shadow-md">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">Email</p>
                <p className="text-sm text-primary group-hover:underline">{SUPPORT_EMAIL}</p>
                <p className="mt-1 text-xs text-muted-foreground">Réponse sous 24h ouvrées.</p>
              </div>
            </Card>
          </a>
          <a href={`https://wa.me/${SUPPORT_WHATSAPP}`} target="_blank" rel="noreferrer" className="group">
            <Card className="flex h-full items-start gap-3 p-5 transition hover:border-emerald-500 hover:shadow-md">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-emerald-500/10 text-emerald-600">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">WhatsApp</p>
                <p className="text-sm text-emerald-700 group-hover:underline">+237 6 70 70 47 70</p>
                <p className="mt-1 text-xs text-muted-foreground">Discussion instantanée avec un agent.</p>
              </div>
            </Card>
          </a>
        </div>

        <Card className="p-6">
          <h2 className="mb-1 font-display text-xl font-bold">Écrivez-nous</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Remplissez ce formulaire, puis choisissez d'envoyer par email ou WhatsApp — votre message sera pré-rempli.
          </p>
          <div className="grid gap-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <Label>Votre nom</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom complet" />
              </div>
              <div>
                <Label>N° de commande (optionnel)</Label>
                <Input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="ex : 3f2a1b4c-…" />
              </div>
            </div>
            <div>
              <Label>Objet</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex : problème de livraison" />
            </div>
            <div>
              <Label>Message</Label>
              <Textarea rows={6} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="Décrivez votre demande en quelques mots…" />
            </div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1 bg-emerald-600 hover:bg-emerald-700">
                <a href={waHref} target="_blank" rel="noreferrer">
                  <MessageCircle className="mr-2 h-4 w-4" />Envoyer par WhatsApp
                </a>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <a href={mailHref}>
                  <Mail className="mr-2 h-4 w-4" />Envoyer par email
                </a>
              </Button>
            </div>
          </div>
        </Card>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Phone className="h-3 w-3" />
          Service client AgroConnect — Cameroun
        </div>
      </div>
    </div>
  );
}
