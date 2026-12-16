"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
export default function ReportsPage() {
  const [stats, setStats] = useState<any>(null);
  useEffect(() => { fetch("/api/stats", { credentials: "include" }).then((r) => r.json()).then((j) => setStats(j.data)); }, []);
  if (!stats) return <Spinner />;
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Reports</h2><Card><pre className="text-xs overflow-auto">{JSON.stringify(stats, null, 2)}</pre></Card></div>);
}