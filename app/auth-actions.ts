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

// Auth errors can contain request data. Log only recognized identifiers and
// fixed descriptions, never raw upstream text, stack traces or request fields.
function logAuthFailure(stage: string, error: unknown) {
  const e = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const status = typeof e.status === "number" && Number.isInteger(e.status) &&
    e.status >= 0 && e.status <= 599 ? e.status : null;
  const names = ["Error", "TypeError", "AuthApiError", "AuthRetryableFetchError",
    "AuthUnknownError", "AuthSessionMissingError", "AuthInvalidTokenResponseError", "AuthError"];
  const codes = ["invalid_credentials", "email_not_confirmed", "over_request_rate_limit",
    "over_email_send_rate_limit", "user_banned", "email_provider_disabled", "unexpected_failure",
    "captcha_failed", "bad_json", "bad_jwt", "validation_failed", "session_not_found",
    "request_timeout", "invalid_api_key", "EAI_AGAIN", "ENOTFOUND", "ECONNRESET", "ETIMEDOUT"];
  const cause = e.cause && typeof e.cause === "object" ? e.cause as Record<string, unknown> : {};
  const code = e.code ?? cause.code;
  const raw = typeof e.message === "string" ? e.message : "";
  const message = raw === "Missing Supabase configuration" ? "Missing Supabase URL or publishable key"
    : /invalid (supabaseurl|url)/i.test(raw) ? "Invalid Supabase URL"
    : /invalid api key|invalid apikey|no api key/i.test(raw) ? "Missing or invalid API key"
    : /invalid login credentials/i.test(raw) ? "Invalid login credentials"
    : /cookie/i.test(raw) ? "Session cookie error"
    : status === 0 || /fetch failed|network error/i.test(raw) ? "Network request failed"
    : status === 429 ? "Rate limit reached"
    : status && status >= 500 ? "Upstream service error"
    : "Authentication operation failed";
  console.error("[CampusFind auth]", {
    stage, name: typeof e.name === "string" && names.includes(e.name) ? e.name : "UnknownError",
    code: typeof code === "string" && codes.includes(code) ? code : null, status, message,
  });
}

export async function authenticate(form: FormData, register: boolean) {
  const email = field(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  let stage = "createClient";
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
      stage = "signUp";
      const { data, error } = await client.auth.signUp({
        email, password, options: { data: { ...details, campus_id } },
      });
      if (error) {
        logAuthFailure(stage, error);
        if (error.code === "weak_password") return { error: "Choose a stronger password." };
        if (error.status === 429) return { error: "Too many attempts. Please wait before trying again." };
        return { error: "Registration failed. Check your details or try logging in." };
      }
      if (!data.session) return { destination: "/login?created=1" };
    } else {
      stage = "signInWithPassword";
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        logAuthFailure(stage, error);
        if (error.code === "email_not_confirmed") return { error: "Confirm your email before logging in." };
        if (error.status === 429) return { error: "Too many attempts. Please wait before trying again." };
        return { error: error.code === "invalid_credentials" ? "Incorrect email or password." : unavailable };
      }
    }

    try {
      stage = "getUser";
      const { data: { user }, error } = await client.auth.getUser();
      if (error) throw error;
      stage = "readProfile";
      const profile = user?.email && user.email_confirmed_at && await readProfile(client, user.id, user.email);
      if (profile) return { destination: portal(profile.role) };
    } catch (error) {
      logAuthFailure(stage, error);
      stage = "signOut";
      await client.auth.signOut({ scope: "local" });
      return { error: "Couldn’t load your campus profile. Try again." };
    }
    stage = "signOut";
    await client.auth.signOut({ scope: "local" });
    return { error: "This account has no verified campus access. Contact your administrator." };
  } catch (error) {
    logAuthFailure(stage, error);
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
