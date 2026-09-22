import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { usePrefetchModules } from "@/hooks/use-prefetch-modules";
import type { User, Session } from "@supabase/supabase-js";

export type AppRole = "customer" | "farmer" | "cooperative" | "admin" | "transformer" | "transporter" | "institution";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  roles: AppRole[];
  loading: boolean;
  rolesLoading: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [rolesLoading, setRolesLoading] = useState(true);
  const rolesRequest = useRef(0);

  const loadRoles = useCallback(async (uid: string | undefined) => {
    const requestId = ++rolesRequest.current;
    if (!uid) {
      setRoles([]);
      setRolesLoading(false);
      return;
    }
    setRolesLoading(true);
    const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    if (requestId !== rolesRequest.current) return;
    if (error) {
      console.warn("Unable to load user roles", error.message);
      setRoles([]);
      setRolesLoading(false);
      return;
    }
    setRoles(((data ?? []) as { role: AppRole }[]).map((r) => r.role));
    setRolesLoading(false);
  }, []);

  const restoreSession = useCallback(async () => {
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const nextSession = sessionData.session;
      if (!nextSession) {
        setSession(null);
        setUser(null);
        await loadRoles(undefined);
        return;
      }

      const { data: userData, error } = await supabase.auth.getUser();
      if (error || !userData.user) {
        await supabase.auth.signOut();
        setSession(null);
        setUser(null);
        await loadRoles(undefined);
        return;
      }

      setSession(nextSession);
      setUser(userData.user);
      await loadRoles(userData.user.id);
    } finally {
      setLoading(false);
    }
  }, [loadRoles]);

  useEffect(() => {
    let initialSessionRestored = false;
    const { data: sub } = supabase.auth.onAuthStateChange((evt, s) => {
      if (evt === "INITIAL_SESSION" && !initialSessionRestored) return;
      setSession(s);
      setUser(s?.user ?? null);
      setLoading(false);
      setTimeout(() => { void loadRoles(s?.user?.id); }, 0);
    });
    restoreSession().finally(() => {
      initialSessionRestored = true;
    });
    return () => sub.subscription.unsubscribe();
  }, [loadRoles, restoreSession]);

  usePrefetchModules(user?.id, roles);

  const refresh = async () => loadRoles(user?.id);
  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setRoles([]);
    setLoading(false);
    navigate({ to: "/auth", replace: true });
  };

  return (
    <Ctx.Provider value={{ user, session, roles, loading, rolesLoading, signOut, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside provider");
  return v;
}
