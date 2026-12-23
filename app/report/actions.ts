"use server";

import { revalidatePath } from "next/cache";
import { categories, locations, photoError, type Category } from "@/lib/items";
import { canManage, validId } from "@/lib/reports";
import { currentUser } from "@/lib/supabase/session";
import { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

async function removeUnused(client: Client, path: string) {
  try {
    const { data, error } = await client.from("items").select("id").eq("photo_path", path).limit(1);
    if (error) return false;
    if (data.length) return true;
    const removed = await client.storage.from("item-photos").remove([path]);
    return !removed.error && !!removed.data?.length;
  } catch {
    return false;
  }
}

async function extension(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  if (file.type === "image/jpeg" && header.startsWith("\xff\xd8\xff")) return "jpg";
  if (file.type === "image/png" && header.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (file.type === "image/webp" && header.startsWith("RIFF") && header.slice(8) === "WEBP") return "webp";
}

const stale = "This report changed or is no longer available. Reload before trying again.";

export async function changeReport(form: FormData): Promise<{ error: string } | { destination: string }> {
  const user = await currentUser();
  const get = (key: string) => String(form.get(key) ?? "").trim();
  if (!user || user.id !== get("account")) return { error: "Your session changed. Reload and log in again." };
  const client = await createClient();
  const id = get("id");
  const deleting = get("action") === "delete";
  let oldPath: string | null = null;
  let owner = user.id;
  if (id || deleting) {
    if (!validId(id)) return { error: stale };
    const { data, error } = await client.from("items")
      .select("reporter_id, reported_on_behalf_of, photo_path, updated_at").eq("id", id).maybeSingle();
    if (error || !data || data.updated_at !== get("version")) return { error: stale };
    owner = data.reporter_id;
    oldPath = data.photo_path;
    if (!canManage(user, { ownerId: owner, onBehalf: data.reported_on_behalf_of !== null })) {
      return { error: "You don’t have permission to change this report." };
    }
  }

  let uploaded: string | undefined;
  let removeOld = deleting;
  if (deleting) {
    const { data, error } = await client.from("items").delete()
      .eq("id", id).eq("updated_at", get("version")).select("id").maybeSingle();
    if (error) return { error: "Couldn’t delete this report. Please try again." };
    if (!data) return { error: stale };
  } else {
    const title = get("title");
    const description = get("description");
    const category = get("category") as Category;
    const location = get("location");
    const report_type = get("type").toLowerCase();
    const item_date = get("date");
    const date = new Date(item_date);
    if (!title || title.length > 80 || !description || description.length > 700 ||
        !categories.includes(category) || !locations.includes(location) ||
        !["lost", "found"].includes(report_type) || !/^\d{4}-\d{2}-\d{2}$/.test(item_date) ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== item_date) {
      return { error: "Check the report fields and enter a valid date." };
    }
    const file = form.get("photo");
    removeOld = get("removePhoto") === "yes";
    if (file instanceof File) {
      if (user.id !== owner) return { error: "Only the reporter can upload a replacement photo." };
      const issue = photoError(file);
      if (issue) return { error: issue };
      const ext = await extension(file);
      if (!ext) return { error: "This photo doesn’t match its file type. Choose a different photo." };
      uploaded = user.id + "/" + crypto.randomUUID() + "." + ext;
      const upload = await client.storage.from("item-photos").upload(uploaded, file, { upsert: false });
      if (upload.error) return { error: "Photo upload failed. Retry or remove the photo." };
      removeOld = true;
    }

    // reporter_id defaults to auth.uid(). The application has no insert grant on it.
    const values = {
      title, description, category, location, report_type, item_date,
      ...(removeOld ? { photo_path: uploaded ?? null, photo_alt: null } : {}),
    };
    const write = id
      ? client.from("items").update(values).eq("id", id).eq("updated_at", get("version"))
      : client.from("items").insert(values);
    const { data, error } = await write.select("id").maybeSingle();
    if (error || !data) {
      if (uploaded && !await removeUnused(client, uploaded)) {
        return { error: "Couldn’t confirm the report or photo cleanup. Check My Activity before retrying." };
      }
      return { error: error ? "Couldn’t save the report. Check My Activity before retrying." : stale };
    }
  }

  const warning = removeOld && oldPath && !await removeUnused(client, oldPath);
  revalidatePath("/", "layout");
  const destination = deleting ? "/explore?deleted=1" : id ? "/explore/" + id + "?updated=1" : "/activity?posted=1";
  return { destination: destination + (warning ? "&cleanup=1" : "") };
}
