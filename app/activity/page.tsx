import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { requireUser } from "@/lib/supabase/session";
import { Activity } from "@/components/activity";
import { ClaimHistory } from "@/components/claim-history";

export const metadata = { title: "My Activity" };
const feedback = new Map([
  ["submit", "Claim submitted. You can track its status here."],
  ["withdraw", "Claim withdrawn."],
  ["approve", "Claim approved. The item is reserved until pickup."],
  ["reject", "Claim rejected."],
  ["return", "Return confirmed. The item is now marked returned."],
]);

export default async function ActivityPage({ searchParams }: {
  searchParams: Promise<{ posted?: string; view?: string; done?: string }>;
}) {
  const { posted, view, done } = await searchParams;
  const user = await requireUser(view === "campus" ? "faculty_admin" : undefined);
  const faculty = user.role === "faculty_admin";
  const tab = view === "claims" || view === "received" || view === "campus" ? view : "reports";
  const message = feedback.get(done ?? "");
  const tabs = [["reports", "My reports"], ["claims", "My claims"], ["received", "Claims received"]];
  if (faculty) tabs.push(["campus", "Campus claims"]);
  return (
    <main id="content" className="container inner-page">
      <div className="page-heading"><h1>My activity</h1><p>Track reports, review ownership claims and confirm returns.</p></div>
      <nav className="claim-tabs" aria-label="Activity views">
        {tabs.map(([key, label]) => <Link key={key} href={"/activity?view=" + key}
          aria-current={tab === key ? "page" : undefined}>{label}</Link>)}
      </nav>
      {message && <p role="status" className="notice"><CheckCircle2 size={19} />{message}</p>}
      <Suspense key={tab} fallback={<p role="status">Loading {tab === "reports" ? "reports" : "claims"}…</p>}>
        {tab === "reports" ? <Activity ownerId={user.id} posted={posted === "1"} />
          : <ClaimHistory view={tab} user={user} />}
      </Suspense>
    </main>
  );
}
