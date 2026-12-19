/**
 * External dependencies
 */
import { type NextRequest, NextResponse } from "next/server";

/**
 * Internal dependencies
 */
import { SESSION_COOKIE, validSession } from "@/server/auth/session";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = validSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (pathname === "/login") {
    return signedIn && request.method === "GET" ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  if (signedIn) {
    return NextResponse.next();
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const login = new URL("/login", request.url);
  if (pathname !== "/") {
    login.searchParams.set("next", `${pathname}${search}`);
  }
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest|robots.txt).*)"],
};
