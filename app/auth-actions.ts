"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/supabase/session";
import { isStudentEmail, portal } from "@/lib/supabase/roles";

function field(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function contact(form: FormData) {
  const full_name = field(form, "name");
  const phone = field(form, "phone");
  const department = field(form, "department");
  if (full_name.length < 2 || full_name.length > 80 || !department || department.length > 80 ||
      !/^[+()0-9 .-]{1,24}$/.test(phone) || phone.replace(/\D/g, "").length < 7) return null;
  return { full_name, phone, department };
}

const invalidContact = "Enter your full name, department and a phone number with at least seven digits.";
const unavailable = "CampusFind couldn’t reach the account service. Please try again.";

export async function authenticate(form: FormData, register: boolean) {
  const email = field(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  try {
    const client = await createClient();
    if (register) {
      if (!isStudentEmail(email)) return { error: "Use your @student.ac.in email address." };
      const details = contact(form);
      if (!details) return { error: invalidContact };
      const campus_id = field(form, "campusId");
      if (!/^[a-z0-9][a-z0-9 /-]{1,39}$/i.test(campus_id)) return { error: "Enter a valid roll number." };
      if (password.length < 8 || password !== form.get("confirmation")) {
        return { error: "Use at least eight characters and make sure both passwords match." };
      }
      const { data, error } = await client.auth.signUp({
        email, password, options: { data: { ...details, campus_id } },
      });
      if (error) {
        if (error.code === "weak_password") return { error: "Choose a stronger password." };
        if (error.status === 429) return { error: "Too many attempts. Please wait before trying again." };
        return { error: "Registration failed. Check your details or try logging in." };
      }
      if (!data.session) return { destination: "/login?created=1" };
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        if (error.code === "email_not_confirmed") return { error: "Confirm your email before logging in." };
        if (error.status === 429) return { error: "Too many attempts. Please wait before trying again." };
        return { error: error.code === "invalid_credentials" ? "Incorrect email or password." : unavailable };
      }
    }

    try {
      const { data: { user } } = await client.auth.getUser();
      const profile = user?.email && user.email_confirmed_at && await readProfile(client, user.id, user.email);
      if (profile) return { destination: portal(profile.role) };
    } catch {
      await client.auth.signOut({ scope: "local" });
      return { error: "Couldn’t load your campus profile. Try again." };
    }
    await client.auth.signOut({ scope: "local" });
    return { error: "This account has no verified campus access. Contact your administrator." };
  } catch {
    return { error: unavailable };
  }
}

export async function logout() {
  try {
    const client = await createClient();
    const { error } = await client.auth.signOut({ scope: "local" });
    return !error;
  } catch {
    return false;
  }
}

export async function saveProfile(form: FormData) {
  const details = contact(form);
  if (!details) return invalidContact;
  try {
    const client = await createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user?.email_confirmed_at || !user.email || user.id !== form.get("account")) {
      return "Your session changed. Reload and log in again.";
    }
    const { data: profile, error } = await client.from("profiles").select("avatar_url, role").eq("id", user.id).maybeSingle();
    if (error || !profile || !(profile.role === "faculty" ||
        (profile.role === "student" && isStudentEmail(user.email)))) {
      return "Couldn’t verify your campus profile. Log in again.";
    }
    const bucket = client.storage.from("avatars");
    const file = form.get("avatar");
    let avatar_url: string | null | undefined;
    if (file instanceof File) {
      if (file.type !== "image/webp" || file.size > 512000) return "Choose a smaller WebP image.";
      avatar_url = user.id + "/" + crypto.randomUUID() + ".webp";
      const upload = await bucket.upload(avatar_url, file);
      if (upload.error) return "Couldn’t upload your photo. Please try again.";
    } else if (form.get("removePhoto") === "yes") {
      avatar_url = null;
    }
    const result = await client.from("profiles")
      .update(avatar_url === undefined ? details : { ...details, avatar_url })
      .eq("id", user.id).select("id").single();
    if (result.error || !result.data) {
      if (avatar_url) await bucket.remove([avatar_url]);
      return "Couldn’t save your profile. Please try again.";
    }
    if (avatar_url !== undefined && profile.avatar_url?.startsWith(user.id + "/")) {
      await bucket.remove([profile.avatar_url]);
    }
    revalidatePath("/", "layout");
    return null;
  } catch {
    return unavailable;
  }
}
