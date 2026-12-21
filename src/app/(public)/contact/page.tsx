"use client";
import { useState } from "react";
import { Mail, MessageSquare, Send, CheckCircle2 } from "@/components/icons";

export default function Contact() {
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  return (
    <div className="hero-glow border-b border-border/60">
      <div className="container-page grid gap-10 py-14 md:grid-cols-5 md:py-20">
        <div className="md:col-span-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">Get in touch</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Contact</h1>
          <p className="mt-4 leading-relaxed text-muted">Have a question about admissions, bootcamps or the portal? Send us a message and our team will respond.</p>
          <div className="mt-8 space-y-4">
            <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-light-blue text-royal"><Mail className="h-5 w-5" /></span><div><p className="text-sm font-semibold text-primary">Email</p><p className="text-sm text-muted">Use the form and we will reply by email</p></div></div>
            <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-light-blue text-royal"><MessageSquare className="h-5 w-5" /></span><div><p className="text-sm font-semibold text-primary">Admissions</p><p className="text-sm text-muted">Questions about applying or enrollment</p></div></div>
          </div>
        </div>
        <div className="md:col-span-3">
          {sent ? (
            <div className="card p-8 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 className="h-7 w-7" /></span>
              <h2 className="mt-4 text-xl font-bold text-primary">Message sent</h2>
              <p className="mt-2 text-muted">Thank you, {form.name}. We will respond to {form.email} soon.</p>
              <button className="btn btn-secondary mt-5" onClick={() => { setSent(false); setForm({ name: "", email: "", message: "" }); }}>Send another message</button>
            </div>
          ) : (
            <form className="card space-y-4 p-6 sm:p-8" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="cname">Your name</label><input id="cname" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="label" htmlFor="cemail">Email</label><input id="cemail" className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              </div>
              <div><label className="label" htmlFor="cmsg">Message</label><textarea id="cmsg" className="input min-h-[130px]" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
              <button className="btn btn-primary w-full py-3">Send Message <Send className="h-4 w-4" /></button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
