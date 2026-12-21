"use client";
import Link from "next/link";
import { WifiOff, RotateCw, Home } from "@/components/icons";

export default function OfflinePage() {
  return (
    <main className="hero-glow flex min-h-screen items-center justify-center px-5">
      <div className="card w-full max-w-md p-8 text-center">
        <span className="icon-tile mx-auto h-14 w-14 rounded-2xl"><WifiOff className="h-6 w-6" /></span>
        <h1 className="mt-5 text-2xl font-extrabold text-primary">You are offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          SMIT BOOTCAMP needs a connection to load live data such as attendance, assignments and dashboards. Check your connection and try again.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button onClick={() => window.location.reload()} className="btn btn-primary"><RotateCw className="h-4 w-4" /> Try again</button>
          <Link href="/" className="btn btn-secondary"><Home className="h-4 w-4" /> Home</Link>
        </div>
      </div>
    </main>
  );
}
