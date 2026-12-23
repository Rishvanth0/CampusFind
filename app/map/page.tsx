import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/session";
import { locationCounts } from "@/lib/reports";
import { CampusMap } from "@/components/campus-map";

export const metadata: Metadata = { title: "Campus Map" };

export default async function MapPage() {
  await requireUser();
  return (
    <main id="content" className="container inner-page">
      <div className="page-heading"><h1>Campus map</h1><p>Find reports by location on the fictional demo campus.</p></div>
      <CampusMap counts={await locationCounts()} />
    </main>
  );
}
