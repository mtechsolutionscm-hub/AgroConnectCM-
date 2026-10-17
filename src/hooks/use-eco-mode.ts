import { useCallback, useSyncExternalStore } from "react";

const KEY = "agroconnect-eco-mode";
const EVT = "eco-mode-change";

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}
const getSnapshot = () => window.localStorage.getItem(KEY) === "1";
const getServerSnapshot = () => false;

/** Mode éco-données : persistant (localStorage), partagé entre composants. */
export function useEcoMode() {
  const eco = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setEco = useCallback((v: boolean) => {
    window.localStorage.setItem(KEY, v ? "1" : "0");
    window.dispatchEvent(new Event(EVT));
  }, []);
  return { eco, setEco, toggle: () => setEco(!eco) };
}
