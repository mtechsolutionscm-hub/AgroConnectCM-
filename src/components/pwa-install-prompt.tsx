import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const DISMISS_KEY = "agroconnect-install-dismissed-at";
const DISMISS_DAYS = 7;

function isAndroid() {
  return /Android/i.test(window.navigator.userAgent);
}

function isIOS() {
  return /iPhone|iPad|iPod/i.test(window.navigator.userAgent);
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
}

function recentlyDismissed() {
  const raw = window.localStorage.getItem(DISMISS_KEY);
  if (!raw) return false;
  const dismissedAt = Number(raw);
  if (!Number.isFinite(dismissedAt)) return false;
  return Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60 * 1000;
}

export function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    if (!(isAndroid() || isIOS()) || isStandalone() || recentlyDismissed()) return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const fallbackTimer = window.setTimeout(() => setVisible((current) => current || !recentlyDismissed()), 1600);
    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  };

  const install = async () => {
    if (!installEvent) {
      setShowHelp(true);
      return;
    }
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "dismissed") {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    }
    setVisible(false);
    setInstallEvent(null);
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-x-3 z-50 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-lift lg:hidden" style={{ bottom: "calc(env(safe-area-inset-bottom) + 4.5rem)" }}>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground" aria-hidden="true">
          <i className="fa-solid fa-download" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Installer AgroConnect</p>
          <p className="text-xs text-muted-foreground">
            {isIOS()
              ? (showHelp ? "Dans Safari, touchez Partager ⬆️ puis « Sur l'écran d'accueil »." : "Ajoutez l'app sur votre iPhone en 2 gestes.")
              : (showHelp ? "Ouvrez le menu Chrome ⋮ puis choisissez Installer l'application." : "Accès rapide depuis votre téléphone Android.")}
          </p>
        </div>
        <Button type="button" size="sm" onClick={install}>{installEvent ? "Installer" : "Voir"}</Button>
        <button type="button" onClick={dismiss} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted" aria-label="Fermer">
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}