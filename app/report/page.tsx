import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/session";
import { canManage, report } from "@/lib/reports";
import { ReportForm } from "@/components/report-form";

export const metadata: Metadata = { title: "Report an Item" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ type?: string; edit?: string }> }) {
  const user = await requireUser();
  const { type, edit } = await searchParams;
  const item = edit ? await report(edit) : undefined;
  if (edit && (!item || !canManage(user, item))) notFound();
  const status = type === "found" ? "Found" : "Lost";
  return (
    <main id="content" className="container inner-page report-page">
      <div className="page-heading">
        <h1>{item ? "Edit report" : "Report an item"}</h1>
        <p>Everyone signed in on campus can see this report. Keep personal information out of the description and photo.</p>
      </div>
      <ReportForm account={user.id} key={item?.updatedAt ?? status} item={item} initialStatus={status} />
    </main>
  );
}
