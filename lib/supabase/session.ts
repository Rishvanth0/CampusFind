import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./server";
import { isStudentEmail, portal, type CampusRole, type CampusUser } from "./roles";

type Client = Awaited<ReturnType<typeof createClient>>;

export async function readProfile(client: Client, id: string, email: string): Promise<CampusUser | null> {
  const { data, error } = await client.from("profiles")
    .select("id, email, full_name, phone, department, campus_id, role, avatar_url")
    .eq("id", id).maybeSingle();
  if (error) throw new Error("Profile lookup failed");
  // Auth supplies the verified address. The UUID-linked profile's email copy
  // is nullable in 001. Reject conflicting addresses if the copy is populated.
  if (!data || data.id !== id) return null;
  if (data.email != null && data.email.toLowerCase() !== email.toLowerCase()) return null;
  if (data.role !== "faculty" && data.role !== "student") return null;
  if (data.role === "student" && !isStudentEmail(email)) return null;

  let photo: string | undefined;
  if (data.avatar_url?.startsWith(id + "/")) {
    const signed = await client.storage.from("avatars").createSignedUrl(data.avatar_url, 3600);
    photo = signed.data?.signedUrl;
  }
  return {
    id, email, name: data.full_name ?? "", phone: data.phone ?? "",
    department: data.department ?? "", campusId: data.campus_id ?? "", photo,
    role: data.role === "faculty" ? "faculty_admin" : "student",
  };
}

// React cache is scoped to one server render. Never share profiles across requests.
export const currentUser = cache(async (): Promise<CampusUser | null> => {
  try {
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user?.email || !user.email_confirmed_at) return null;
    return await readProfile(client, user.id, user.email);
  } catch {
    return null;
  }
});

export async function requireUser(role?: CampusRole) {
  const user = await currentUser();
  if (!user) redirect("/login?required=1");
  if (role && role !== user.role) redirect(portal(user.role));
  return user;
}
