import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { notFound } from "next/navigation";
import { ClaimForm } from "@/components/claim-forms";
import { requireUser } from "@/lib/supabase/session";
import { report } from "@/lib/reports";
import { formatDate } from "@/lib/items";

export const metadata = { title: "Claim an item" };

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const item = await report((await params).id);
  if (!item) notFound();
  const reason = item.claimState === "own" ? "You can’t claim your own report."
    : item.claimState === "unavailable" ? "This item isn’t available for claims."
    : item.claimState === "pending" ? "You already have an active claim for this item." : null;
  return (
    <main id="content" className="container inner-page report-page">
      <Link className="text-link back-link" href={"/explore/" + item.id}><ArrowRight size={17} /> Back to report</Link>
      <div className="page-heading">
        <p className="eyebrow"><span /> Ownership verification</p>
        <h1>Claim this item</h1>
        <p className="claim-context">{item.title} · {item.location} · {formatDate(item.date)}</p>
      </div>
      {reason ? <div className="empty-state">
        <p role="status">{reason}</p><Link className="text-link" href="/activity?view=claims">View my claims</Link>
      </div> : <ClaimForm account={user.id} item={item.id} />}
    </main>
  );
}
