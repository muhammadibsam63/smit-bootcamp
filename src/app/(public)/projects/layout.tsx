import type { Metadata } from "next";

export const metadata: Metadata = { title: "Student Projects" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
