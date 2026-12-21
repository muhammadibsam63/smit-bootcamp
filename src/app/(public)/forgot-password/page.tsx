"use client";
import { useState } from "react";
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setLoading(true); await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }); setDone(true); setLoading(false); };
  return (<div className="container-page py-16 max-w-md"><h1 className="text-3xl font-bold text-primary mb-6">Forgot Password</h1>{done ? <p className="text-success">If the account exists, a reset link has been sent.</p> : (<form onSubmit={submit} className="space-y-4"><input className="input" type="email" required placeholder="Enter your email address" value={email} onChange={(e) => setEmail(e.target.value)} /><button className="btn btn-primary w-full" disabled={loading}>{loading ? "Sending..." : "Send Reset Link"}</button></form>)}</div>);
}