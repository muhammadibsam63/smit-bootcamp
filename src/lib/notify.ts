import { connectDB } from "@/lib/db";
import { Notification } from "@/lib/models/Communication";
import { User } from "@/lib/models/User";
import { sendEmail, notificationEmail } from "@/lib/email";

export type NotificationType =
  | "account"
  | "security"
  | "attendance"
  | "correction"
  | "batch"
  | "announcement"
  | "general";

/** Creates an in-app notification and, if the user allows it, also emails them. Never throws. */
export async function notifyUser(
  userId: string,
  input: { title: string; body: string; link?: string; type?: NotificationType; email?: boolean }
) {
  try {
    await connectDB();
    await Notification.create({
      userId,
      title: input.title,
      body: input.body,
      link: input.link,
      type: input.type || "general",
    });
    if (input.email !== false) {
      const user = await User.findById(userId).select("email name preferences status");
      if (user && user.preferences?.emailNotifications !== false) {
        const tpl = notificationEmail(input.title, input.body, input.link);
        await sendEmail({ to: user.email, subject: tpl.subject, html: tpl.html, kind: `notification:${input.type || "general"}` });
      }
    }
  } catch (e) {
    console.error("notifyUser failed", e);
  }
}
