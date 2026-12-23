import "server-only";
import { createClient } from "./supabase/server";
import type { CampusUser } from "./supabase/roles";
import type { CampusItem } from "./items";

export type ClaimView = "claims" | "received" | "campus";
export type Claim = {
  id: string;
  claimant_id: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  ownership_evidence: string;
  identifying_details: string | null;
  verification_notes: string | null;
  created_at: string;
  returned_at: string | null;
  items: { id: string; title: string; reporter_id: string; status: CampusItem["availability"] };
};

export async function hasActiveClaim(client: Awaited<ReturnType<typeof createClient>>, itemId: string, account: string) {
  const { data, error } = await client.from("claims").select("id")
    .eq("item_id", itemId).eq("claimant_id", account).in("status", ["pending", "approved"]).maybeSingle();
  if (error) throw new Error("Could not check your claims");
  return !!data;
}

export async function claimHistory(view: ClaimView, user: CampusUser) {
  if (view === "campus" && user.role !== "faculty_admin") throw new Error("Faculty access required");
  const client = await createClient();
  const claims: Claim[] = [];
  for (;;) {
    let query = client.from("claims").select(
      "id, claimant_id, status, ownership_evidence, identifying_details, verification_notes, created_at, returned_at, items!inner(id, title, reporter_id, status)"
    ).order("created_at", { ascending: false }).order("id");
    if (view === "claims") query = query.eq("claimant_id", user.id);
    if (view === "received") query = query.eq("items.reporter_id", user.id);
    const { data, error } = await query.range(claims.length, claims.length + 99).returns<Claim[]>();
    if (error) throw new Error("Could not load claims");
    claims.push(...data);
    if (data.length < 100) return claims;
  }
}
