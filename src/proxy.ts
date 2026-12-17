import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const protectedPrefixes = ["/hr", "/staff", "/mentor", "/student"];

/**
 * Lightweight route guard: redirects guests to /login when no session cookie exists.
 * Real authorization is always enforced again on the server in every API route.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (protectedPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    const cookie = req.cookies.get("smit_session");
    if (!cookie) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }
  return NextResponse.next();
}

export const config = { matcher: ["/hr/:path*", "/staff/:path*", "/mentor/:path*", "/student/:path*"] };
