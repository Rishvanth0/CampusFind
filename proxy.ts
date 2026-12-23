import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  if (!config) return NextResponse.next();

  const outgoing = new NextResponse();
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(updates, headers) {
        for (const { name, value, options } of updates) {
          request.cookies.set(name, value);
          outgoing.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers)) {
          outgoing.headers.set(name, value);
        }
      },
    },
  });

  // Refresh cookies here. Protected pages and server actions verify the user separately.
  await supabase.auth.getClaims();
  return NextResponse.next({ request, headers: outgoing.headers });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|images/).*)"],
};
