"use client";
import { UserCog } from "@/components/icons";
import { AccountSettings } from "@/components/AccountSettings";

/** System › Profile Management: HR's own profile, password, MFA and notification preferences. */
export default function ProfileManagementPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><UserCog className="h-3.5 w-3.5" /> System</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Profile Management</h2>
        <p className="mt-1.5 text-sm text-muted">Manage your HR profile, password, two-factor authentication, sessions and notification preferences.</p>
      </div>
      <AccountSettings />
    </div>
  );
}
