import Link from "next/link";
import { LogoMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="hero-glow flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <LogoMark className="h-16 w-16" />
      <h1 className="mt-5 text-6xl font-extrabold text-primary">404</h1>
      <p className="mt-3 text-muted">This page could not be found.</p>
      <Link href="/" className="btn btn-primary mt-6">Go to homepage</Link>
    </div>
  );
}
