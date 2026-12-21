"use client";
import { Suspense } from "react";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
function Inner() {
  const sp = useSearchParams();
  const token = sp.get("token") || "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setError(""); const res = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) }); const json = await res.json(); if (!res.ok) setError(json.error || "Failed"); else setDone(true); };
  return (<div className="container-page py-16 max-w-md"><h1 className="text-3xl font-bold text-primary mb-6">Reset Password</h1>{done ? <p className="text-success">Password reset successful. <a href="/login" className="text-royal">Sign in</a></p> : (<form onSubmit={submit} className="space-y-4"><label className="label" htmlFor="reset-password">New password</label><input id="reset-password" className="input" type="password" required minLength={6} placeholder="Create a new password" value={password} onChange={(e) => setPassword(e.target.value)} /><button className="btn btn-primary w-full">Reset Password</button>{error && <p className="text-danger text-sm">{error}</p>}</form>)}</div>);
}
export default function ResetPassword() { return <Suspense fallback={<div className="container-page py-16">Loading...</div>}><Inner /></Suspense>; }