"use client";
import { Settings } from "@/components/icons";
import { AttendancePolicyPanel } from "@/components/AttendancePolicyPanel";
import { AccountSettings } from "@/components/AccountSettings";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><Settings className="h-3.5 w-3.5" /> System</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Settings</h2>
        <p className="mt-1.5 text-sm text-muted">Attendance policy, campus GPS, your password, notifications and security.</p>
      </div>
      <AttendancePolicyPanel />
      <div>
        <h3 className="font-display text-lg font-extrabold text-primary">My account</h3>
        <p className="mb-4 mt-1 text-sm text-muted">Settings for your own HR account.</p>
        <AccountSettings />
      </div>
    </div>
  );
}
