"use server";

import { categories, locations, photoError, type Category } from "@/lib/items";
import { canManage, validId } from "@/lib/reports";
import { currentUser } from "@/lib/supabase/session";
import { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

type Result = { error: string; unconfirmed?: boolean } | { destination: string };
const unconfirmed = {
  error: "Couldn’t confirm the save. Check the report before submitting again.",
  unconfirmed: true,
};

// A lost response can mean the write committed. Never delete a referenced photo
// or interpret a failed reference check as an empty result.
async function reconcilePhoto(client: Client, path: string) {
  try {
    const { data, error } = await client.from("items").select("id").eq("photo_path", path).limit(1);
    if (error) return "unknown";
    if (data.length) return "linked";
    const removed = await client.storage.from("item-photos").remove([path]);
    return !removed.error && removed.data?.length ? "removed" : "unknown";
  } catch {
    return "unknown";
  }
}

function extension(file: File, buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
  const header = String.fromCharCode(...bytes);
  if (file.type === "image/jpeg" && header.startsWith("\xff\xd8\xff")) return "jpg";
  if (file.type === "image/png" && header.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (file.type === "image/webp" && header.startsWith("RIFF") && header.slice(8) === "WEBP") return "webp";
}

const stale = "This report changed or is no longer available. Reload before trying again.";

export async function changeReport(form: FormData): Promise<Result> {
  try {
    return await saveReport(form);
  } catch {
    // Do not serialize upstream errors (request details may contain private data).
    console.warn("[reports] Could not confirm the report operation");
    return unconfirmed;
  }
}

async function saveReport(form: FormData): Promise<Result> {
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
    if (error?.message === "claim_in_progress") return { error: "Resolve pending claims and complete any approved handover before deleting this report." };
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
    if (file !== null) {
      if (typeof file === "string") return { error: "Choose a valid photo or remove the attachment." };
      if (user.id !== owner) return { error: "Only the reporter can upload a replacement photo." };
      const issue = photoError(file);
      if (issue) return { error: issue };
      let buffer: ArrayBuffer;
      try {
        buffer = await file.arrayBuffer();
      } catch {
        return { error: "Couldn’t read the selected photo. Please select it again." };
      }
      const ext = extension(file, buffer);
      if (!ext) return { error: "This photo doesn’t match its file type. Choose a different photo." };
      uploaded = user.id + "/" + crypto.randomUUID() + "." + ext;
      // Send the validated bytes directly rather than encoding a second multipart stream.
      const upload = await client.storage.from("item-photos").upload(uploaded, buffer, {
        contentType: file.type, upsert: false,
      }).catch(() => null);
      if (!upload || upload.error) {
        const status = upload?.error?.status;
        console.warn("[reports] Photo upload failed", status ?? "network");
        if ((!status || status >= 500) && await reconcilePhoto(client, uploaded) === "unknown") {
          return { error: "Report not published. Photo cleanup couldn’t be confirmed. Please contact the campus administrator." };
        }
        return { error: status === 403 ? "Photo upload denied. Sign in again or contact the campus administrator."
          : "Photo upload failed. Retry or remove the photo." };
      }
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
    // The SDK generally returns an error object, but a transport can also reject.
    const result = await Promise.resolve(write.select("id").maybeSingle()).catch(() => null);
    if (!result?.data) {
      const photo = uploaded ? await reconcilePhoto(client, uploaded) : null;
      if (photo !== "linked") {
        console.warn("[reports] Report write not confirmed", result?.status ?? "network", photo);
        if (photo === "unknown") return { ...unconfirmed, error: "Couldn’t confirm the report or photo cleanup. Check the report before retrying." };
        if (!result) return unconfirmed;
        if (result.error?.message === "claim_in_progress") return { error: "Keep the report type unchanged while claims are active or after a return." };
        if (result.status === 401 || result.status === 403 || result.error?.code === "42501") {
          return { error: "Permission denied. Check your campus login or contact the administrator." };
        }
        if (!result.error && id) return { error: stale };
        if (result.status >= 400 && result.status < 500) return { error: "Report rejected. Check your entries and try again." };
        return unconfirmed;
      }
    }
  }

  const warning = removeOld && oldPath && await reconcilePhoto(client, oldPath) === "unknown";
  // Report pages read live, request-scoped data. Returning just the result avoids
  // streaming a fresh copy of the entire current layout during navigation.
  const destination = deleting ? "/explore?deleted=1" : id ? "/explore/" + id + "?updated=1" : "/activity?posted=1";
  return { destination: destination + (warning ? "&cleanup=1" : "") };
}
