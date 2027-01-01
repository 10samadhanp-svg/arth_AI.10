import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const STUDENT_PROTECTED_PATHS = [
  "/dashboard",
  "/studio",
  "/explorer",
  "/concept-bridge",
  "/explore",
  "/tutor",
  "/library",
  "/quiz",
  "/settings",
];

const TEACHER_PROTECTED_PATHS = ["/teacher"];

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

function getLoginRedirectPath(pathname: string): string | null {
  if (matchesPrefix(pathname, TEACHER_PROTECTED_PATHS)) {
    return "/login/teacher";
  }
  if (matchesPrefix(pathname, STUDENT_PROTECTED_PATHS)) {
    return "/login/student";
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const loginRedirect = getLoginRedirectPath(pathname);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    if (loginRedirect) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = loginRedirect;
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && loginRedirect) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = loginRedirect;
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/studio/:path*",
    "/explorer/:path*",
    "/concept-bridge/:path*",
    "/explore/:path*",
    "/tutor/:path*",
    "/library/:path*",
    "/quiz/:path*",
    "/settings/:path*",
    "/teacher/:path*",
  ],
};
