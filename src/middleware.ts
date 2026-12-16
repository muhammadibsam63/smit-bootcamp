import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
const protectedPrefixes = ["/hr", "/staff", "/mentor", "/student"];
export function middleware(req: NextRequest) {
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