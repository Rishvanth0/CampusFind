"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hasActiveClaim } from "@/lib/claims";
import { validId } from "@/lib/reports";
import { currentUser } from "@/lib/supabase/session";
import { createClient } from "@/lib/supabase/server";

export async function manageClaim(_previous: string, form: FormData): Promise<string> {
  const user = await currentUser();
  const field = (name: string) => String(form.get(name) ?? "").trim();
  if (!user || user.id !== field("account")) return "Your session changed. Please reload and sign in again.";
  if (field("view") === "campus" && user.role !== "faculty_admin") return "Faculty access required.";
  const action = field("action");
  const itemId = field("item");
  const claimId = field("claim");
  const submit = action === "submit";
  if (!["submit", "withdraw", "approve", "reject", "return"].includes(action) ||
      !validId(itemId) || (!submit && !validId(claimId))) return "Invalid request. Please reload the page.";
  const description = field("description");
  const details = field("details");
  if (submit && (description.length < 10 || details.length < 5 || description.length > 2000 || details.length > 2000)) {
    return "Describe your ownership in at least 10 characters and include at least 5 characters of identifying details.";
  }

  try {
    const client = await createClient();
    const { error } = await client.rpc("manage_claim", {
      p_action: action, p_item_id: itemId, p_claim_id: submit ? null : claimId,
      p_description: submit ? description : null, p_details: submit ? details : null,
    });
    if (error) {
      if (error.code === "23505") return "An active claim already exists. Refresh My Activity to see the latest decision.";
      if (error.message === "claim_unavailable") return "This item is no longer available for claims.";
      if (error.message === "claim_forbidden") return "You don’t have permission to do that.";
      if (error.message === "claim_changed") return "This claim has changed. Refresh My Activity before trying again.";
      if (error.message === "claim_evidence") return "Please complete both ownership questions.";
      if (error.code === "42501") return "Claim access denied. Check your campus account or contact your administrator.";
      return "Couldn’t save the claim. Check My Activity before trying again.";
    }
    // The RPC returns void. Confirm visibility through the claimant's own RLS
    // session before reporting success on the report.
    if (submit && !await hasActiveClaim(client, itemId, user.id)) {
      return "Couldn’t verify an active claim. Check My Activity before submitting again.";
    }
  } catch {
    return "Couldn’t confirm the change. Check your connection and My Activity.";
  }

  revalidatePath("/", "layout");
  if (submit) redirect("/explore/" + itemId + "?submitted=1");
  const view = action === "withdraw" ? "claims"
    : user.role === "faculty_admin" && field("view") === "campus" ? "campus" : "received";
  redirect("/activity?view=" + view + "&done=" + action);
}
