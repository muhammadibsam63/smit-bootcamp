"use client";
import { Settings } from "@/components/icons";
import { AccountSettings } from "@/components/AccountSettings";

export default function MentorSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><Settings className="h-3.5 w-3.5" /> Account</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Settings</h2>
        <p className="mt-1.5 text-sm text-muted">Manage your password, notification preferences and active sessions.</p>
      </div>
      <AccountSettings />
    </div>
  );
}
