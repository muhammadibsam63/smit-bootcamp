import type { Metadata } from "next";

export const metadata: Metadata = { title: "Assigned Work" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
