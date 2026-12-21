import PortalLogin from "@/components/PortalLogin";

export const metadata = { title: "Sign In — SMIT BOOTCAMP" };

/**
 * Direct sign-in page with Staff | Student tabs above the email field.
 * Staff tab is the default; /login?portal=student preselects Student.
 * Portal-role matching is enforced on the server.
 */
export default function LoginPage() {
  return <PortalLogin />;
}
