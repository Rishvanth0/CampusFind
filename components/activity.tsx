import Link from "next/link";
import { CheckCircle2, ClipboardList, Plus } from "lucide-react";
import { reports as loadReports } from "@/lib/reports";
import { ItemGrid } from "./items";

export async function Activity({ posted, ownerId }: { posted: boolean; ownerId: string }) {
  const reports = await loadReports(ownerId);
  return (
    <>
      {posted && reports.length > 0 && <p className="notice" role="status"><CheckCircle2 size={20} /> Your report was published to the campus board.</p>}
      {reports.length ? <ItemGrid items={reports} /> : (
        <div className="empty-state"><ClipboardList size={29} /><h2>No reports yet</h2><p>Reports you submit will appear here.</p><Link className="button button-primary" href="/report"><Plus size={17} /> New report</Link></div>
      )}
    </>
  );
}
