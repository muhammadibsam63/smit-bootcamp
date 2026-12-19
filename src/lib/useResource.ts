"use client";
import { useCallback, useEffect, useState } from "react";
export function useResource<T = any>(url: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch(url, { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed");
      setItems(json.data?.items || json.data || []);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  const create = async (body: any) => {
    const res = await fetch(url.split("?")[0], { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Failed");
    await load();
    return json.data;
  };
  const update = async (id: string, body: any, path?: string) => {
    const base = path || url.split("?")[0];
    const res = await fetch(`${base}/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Failed");
    await load();
    return json.data;
  };
  const remove = async (id: string, path?: string) => {
    const base = path || url.split("?")[0];
    const res = await fetch(`${base}/${id}`, { method: "DELETE", credentials: "include" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Failed");
    await load();
  };
  return { items, loading, error, reload: load, create, update, remove };
}