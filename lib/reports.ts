import "server-only";
import { createClient } from "./supabase/server";
import type { CampusUser } from "./supabase/roles";
import type { CampusItem, Category } from "./items";

const columns = "id, reporter_id, updated_at, title, category, description, report_type, location, item_date, photo_path, photo_alt, reported_on_behalf_of";
type Row = {
  id: string; reporter_id: string; updated_at: string; title: string; category: Category;
  description: string; report_type: "lost" | "found"; location: string; item_date: string;
  photo_path: string | null; photo_alt: string | null; reported_on_behalf_of: string | null;
};

export function canManage(user: CampusUser, item: Pick<CampusItem, "ownerId" | "onBehalf">) {
  return user.role === "faculty_admin" || (user.id === item.ownerId && !item.onBehalf);
}

export function validId(value: string) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
}

// Keep the existing client-side search complete beyond the API's page limit.
async function rows<T>(select: string, ownerId?: string, id?: string) {
  const client = await createClient();
  const result: T[] = [];
  const size = 250;
  for (;;) {
    let query = client.from("items").select(select)
      .order("created_at", { ascending: false }).order("id");
    if (ownerId) query = query.eq("reporter_id", ownerId);
    if (id) query = query.eq("id", id);
    const { data, error } = await query.range(result.length, result.length + size - 1).returns<T[]>();
    if (error) throw new Error("Reports unavailable");
    result.push(...data);
    if (data.length < size) return result;
  }
}

export async function locationCounts() {
  const counts: Record<string, number> = Object.create(null);
  for (const { location } of await rows<{ location: string }>("location")) {
    counts[location] = (counts[location] ?? 0) + 1;
  }
  return { ...counts };
}

export async function reports(ownerId?: string, id?: string): Promise<CampusItem[]> {
  const records = await rows<Row>(columns, ownerId, id);
  const paths = records.flatMap(row => row.photo_path ? [row.photo_path] : []);
  const images = new Map<string, string>();
  if (paths.length) {
    const bucket = (await createClient()).storage.from("item-photos");
    for (let start = 0; start < paths.length; start += 100) {
      const { data } = await bucket.createSignedUrls(paths.slice(start, start + 100), 3600);
      for (const photo of data ?? []) {
        if (photo.path && photo.signedUrl && !photo.error) images.set(photo.path, photo.signedUrl);
      }
    }
  }
  return records.map(row => ({
    id: row.id, ownerId: row.reporter_id, updatedAt: row.updated_at,
    title: row.title, category: row.category, description: row.description,
    status: row.report_type === "lost" ? "Lost" : "Found",
    location: row.location, date: row.item_date, onBehalf: row.reported_on_behalf_of !== null,
    hasPhoto: !!row.photo_path, image: images.get(row.photo_path ?? ""), alt: row.photo_alt ?? undefined,
  }));
}

export async function report(id: string) {
  return validId(id) ? (await reports(undefined, id))[0] : undefined;
}
