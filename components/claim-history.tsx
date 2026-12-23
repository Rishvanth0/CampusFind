import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { claimHistory, type ClaimView } from "@/lib/claims";
import { formatDate } from "@/lib/items";
import type { CampusUser } from "@/lib/supabase/roles";
import { ClaimControls } from "./claim-forms";

const labels = { pending: "Pending", approved: "Approved", rejected: "Rejected", withdrawn: "Withdrawn" };
const empty = {
  claims: "You haven’t submitted a claim yet.",
  received: "No one has submitted a claim on your found reports yet.",
  campus: "There are no claims on campus yet.",
};

export async function ClaimHistory({ user, view }: { user: CampusUser; view: ClaimView }) {
  const claims = await claimHistory(view, user);
  if (!claims.length) return <div className="empty-state">
    <ClipboardList size={27} /><h2>No claims yet</h2><p>{empty[view]}</p>
    <Link className="text-link" href="/explore">Explore items</Link>
  </div>;

  return <section className="claim-list" aria-label="Ownership claims">
    {claims.map(claim => {
      const item = claim.items;
      const mine = claim.claimant_id === user.id;
      const reviewer = !mine && (user.role === "faculty_admin" || item.reporter_id === user.id);
      const waiting = claim.status === "approved" && item.status === "claimed";
      const mode = mine && claim.status === "pending" ? "withdraw"
        : reviewer && claim.status === "pending" && item.status === "open" ? "review"
        : reviewer && waiting ? "return" : null;
      return <article key={claim.id} className="claim-record">
        <header>
          <div>
            <p className="eyebrow">Claim {claim.id.slice(0, 8)} · {formatDate(claim.created_at)}</p>
            <h2><Link href={"/explore/" + item.id}>{item.title}</Link></h2>
          </div>
          <span className={"status-pill claim-" + claim.status}><span />{labels[claim.status]}</span>
        </header>
        {mine && view === "campus" && <p>Your submission</p>}
        {claim.verification_notes && <p>{claim.verification_notes}</p>}
        {waiting && <p>{mine ? "Approved. Show your claim reference to the finder at pickup." : "Awaiting pickup. Confirm the return only after handing over the item."}</p>}
        {claim.returned_at && <p className="profile-saved">Returned on {formatDate(claim.returned_at)}</p>}
        <details>
          <summary>Private ownership answers</summary>
          <h3>Ownership description</h3><p>{claim.ownership_evidence}</p>
          {claim.identifying_details && <><h3>Identifying details</h3><p>{claim.identifying_details}</p></>}
        </details>
        {mode && <ClaimControls account={user.id} item={item.id} claim={claim.id} view={view} mode={mode} />}
      </article>;
    })}
  </section>;
}
