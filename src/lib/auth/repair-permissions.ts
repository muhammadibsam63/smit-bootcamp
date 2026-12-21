import { User } from "@/lib/models/User";
import { audit, newCorrelationId } from "@/lib/audit";
import { repairPermissions } from "@/lib/role-permissions";
import type { SessionUser } from "./session";

export interface RepairSummary {
  checked: number;
  repaired: number;
  alreadyCorrect: number;
  details: { id: string; email: string; role: string; added: string[]; removed: string[] }[];
}

/**
 * Idempotent repair of existing accounts' stored permissions.
 *
 * Deliberately HR-triggered (POST /api/users/repair-permissions) rather than
 * automatic on list/login: a GET or a sign-in silently rewriting accounts
 * would be surprising and hard to audit. HR runs it once from the Users page;
 * running it again changes nothing. Each changed account is audit-logged.
 * Roles are never modified, so repair can never grant HR.
 */
export async function repairUserPermissions(
  actor: SessionUser,
  opts: { userId?: string; ip?: string } = {}
): Promise<RepairSummary> {
  const filter = opts.userId ? { _id: opts.userId } : { deletedAt: { $eq: null } };
  const users = await User.find(filter).select("email role permissions permissionsCustomized");
  const correlationId = newCorrelationId();
  const summary: RepairSummary = { checked: users.length, repaired: 0, alreadyCorrect: 0, details: [] };

  for (const user of users) {
    const result = repairPermissions(user.role, user.permissions || []);
    const customized = user.role !== "hr";
    if (!result.changed && !!user.permissionsCustomized === customized) {
      summary.alreadyCorrect += 1;
      continue;
    }
    user.permissions = result.permissions;
    user.permissionsCustomized = customized;
    await user.save();
    summary.repaired += 1;
    summary.details.push({
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      added: result.added,
      removed: result.removed,
    });
    await audit(
      actor,
      "user.permissions_repaired",
      "User",
      user._id.toString(),
      { role: user.role, email: user.email, added: result.added, removed: result.removed },
      opts.ip,
      { correlationId, sourceModule: "users" }
    );
  }
  return summary;
}
