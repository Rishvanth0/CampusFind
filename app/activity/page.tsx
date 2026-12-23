import { requireUser } from "@/lib/supabase/session";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Activity } from "@/components/activity";

export const metadata: Metadata = { title: "My Activity" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ posted?: string }> }) {
  const user = await requireUser();
  const { posted } = await searchParams;
  return (
    <main id="content" className="container inner-page">
      <div className="page-heading"><h1>My activity</h1><p>Reports you’ve shared with your campus.</p></div>
      <Suspense fallback={<p role="status">Loading your reports…</p>}>
        <Activity ownerId={user.id} posted={posted === "1"} />
      </Suspense>
    </main>
  );
}
