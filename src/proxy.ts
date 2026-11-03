import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { GUIDE_PATH } from "@/content/guide/pages";
import { USE_CASES_PATH } from "@/content/use-cases/pages";
import { LEGAL_PAGES } from "@/content/legal/pages";
import { RESOURCES_PATH } from "@/content/resources/pages";
import { routing } from "@/i18n/routing";
import { incomingRequestId, REQUEST_ID_HEADER } from "@/lib/log/request-id";
import { updateSession } from "@/lib/supabase/middleware";

const handleI18nRouting = createIntlMiddleware(routing);

// The locale root (/fr) is the public landing page. Exact match only, so
// nothing nested under it becomes public by accident.
const PUBLIC_EXACT_PATHS = ["/"];

// Routes reachable without a session, with everything nested under them
// (paths without the locale prefix).
const PUBLIC_PATHS = [
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/auth/callback",
  "/hors-ligne",
  // The invitation page works signed out: the token in the link is the proof.
  "/invitations",
  // Where a deleted account lands: the session is already gone (KRB-186).
  "/compte-supprime",
  // Prices and offers (KRB-179). Signed-in users read them too.
  "/tarifs",
  // Mentions légales, privacy policy, CGU, CGV and data processing agreement.
  // Signed-in users read them too: they are not in SIGNED_IN_REDIRECT_PATHS.
  ...Object.values(LEGAL_PAGES),
  // The user guide (KRB-199), linked from the public footer and the app menu.
  GUIDE_PATH,
  // One page per kind of report (KRB-262). Signed-in users read them too.
  USE_CASES_PATH,
  // The guides and their list (KRB-277). Signed-in users read them too.
  RESOURCES_PATH,
];

const LOCALE_PREFIX = new RegExp(`^/(${routing.locales.join("|")})(?=/|$)`);

function stripLocale(pathname: string) {
  return pathname.replace(LOCALE_PREFIX, "") || "/";
}

function isPublicPath(path: string) {
  return (
    PUBLIC_EXACT_PATHS.includes(path) || PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`))
  );
}

// Signed-in users skip the landing, sign-in and sign-up pages.
const SIGNED_IN_REDIRECT_PATHS = ["/", "/connexion", "/inscription"];

// Every page and server action gets a request id for the logs (KRB-138).
// next-intl copies request.headers into NextResponse.next({ request: { headers } }),
// the Next.js way to pass request headers on, so the id set here is what
// headers() returns in server components and actions (src/lib/log). The
// response carries it too, so a user can quote it.
export async function proxy(request: NextRequest) {
  const requestId = incomingRequestId(request.headers);
  request.headers.set(REQUEST_ID_HEADER, requestId);
  const response = await handle(request);
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

async function handle(request: NextRequest) {
  const response = handleI18nRouting(request);

  // Locale redirect (e.g. "/" -> "/fr"): let it happen first.
  if (response.headers.has("location")) {
    return response;
  }

  const user = await updateSession(request, response);
  const path = stripLocale(request.nextUrl.pathname);
  const locale = routing.defaultLocale;

  if (!user && !isPublicPath(path)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/connexion`;
    url.search = "";
    if (path !== "/") {
      url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    }
    return redirectWithCookies(url, response);
  }

  if (user && SIGNED_IN_REDIRECT_PATHS.includes(path)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/tableau-de-bord`;
    url.search = "";
    return redirectWithCookies(url, response);
  }

  return response;
}

// Keep refreshed auth cookies when replacing the response with a redirect.
function redirectWithCookies(url: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  // Skip API routes, the Sentry tunnel (/monitoring), Next internals, PWA
  // assets and any file with an extension.
  matcher: [
    "/((?!api|monitoring|_next/static|_next/image|_vercel|sw\\.js|workbox-.*|swe-worker-.*|fallback-.*|manifest\\.webmanifest|icons/|.*\\..*).*)",
  ],
};
