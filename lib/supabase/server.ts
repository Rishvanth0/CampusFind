import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireSupabaseConfig } from "./config";

export async function createClient() {
  const { url, key } = requireSupabaseConfig();
  const store = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(updates) {
        try {
          for (const { name, value, options } of updates) {
            store.set(name, value, options);
          }
        } catch (error) {
          // Server Components have read-only cookies. Proxy persists refreshes.
          if (!(error instanceof Error && error.message.includes("Cookies can only be modified"))) {
            throw error;
          }
        }
      },
    },
  });
}
