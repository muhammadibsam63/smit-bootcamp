"use client";
import { createContext, useContext, useEffect, useState } from "react";
export type AuthUser = { id: string; email: string; name: string; role: "hr" | "staff" | "mentor" | "student"; permissions: string[]; avatarUrl?: string | null };
const Ctx = createContext<{ user: AuthUser | null; loading: boolean; refresh: () => Promise<void>; logout: () => Promise<void> }>({ user: null, loading: true, refresh: async () => {}, logout: async () => {} });
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) { const json = await res.json(); setUser(json.data); } else setUser(null);
    } catch { setUser(null); }
    setLoading(false);
  };
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    setUser(null);
    window.location.replace(new URL("/login", window.location.origin).toString());
  };
  useEffect(() => { refresh(); }, []);
  return <Ctx.Provider value={{ user, loading, refresh, logout }}>{children}</Ctx.Provider>;
}
export function useAuth() { return useContext(Ctx); }