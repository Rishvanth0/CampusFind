import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Supabase connection", robots: { index: false } };

async function checkConnection() {
  const config = getSupabaseConfig();
  if (!config) return "Supabase configuration is missing. Check .env.local and restart Next.js.";

  try {
    const response = await fetch(new URL("/auth/v1/settings", config.url), {
      headers: { apikey: config.key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return `Supabase Auth returned HTTP ${response.status}.`;
    const settings = await response.json();
    return typeof settings?.disable_signup === "boolean"
      ? "Connected to Supabase Auth."
      : "Unexpected response from Supabase Auth.";
  } catch {
    return "Connection failed. Check the project URL and server network access.";
  }
}

export default async function SupabaseTest() {
  const result = await checkConnection();
  return (
    <main id="content" className="container inner-page">
      <div className="empty-state">
        <h1>Supabase connection</h1>
        <p>{result}</p>
      </div>
    </main>
  );
}
