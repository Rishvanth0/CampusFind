import type { Metadata } from "next";
import { Board } from "@/components/board";
import { requireUser } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Explore Items" };

export default async function ExplorePage({ searchParams }: {
  searchParams: Promise<{ location?: string | string[]; deleted?: string; cleanup?: string }>;
}) {
  await requireUser();
  const { location, deleted, cleanup } = await searchParams;
  return <main id="content">
    {deleted === "1" && <div className="container"><p className="notice" role="status">Report deleted.</p></div>}
    {cleanup === "1" && <div className="container"><p className="form-error" role="alert">The old photo could not be removed from storage.</p></div>}
    <Board key={String(location ?? "")} initialLocation={typeof location === "string" ? location : ""} />
  </main>;
}
