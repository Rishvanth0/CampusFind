"use client";

import Link from "next/link";
import { Camera, CheckCircle2, ClipboardList, Plus, Save } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { saveProfile } from "@/app/auth-actions";
import { roleLabel, type CampusUser } from "@/lib/supabase/roles";
import type { CampusItem } from "@/lib/items";
import { Avatar } from "./account-menu";
import { ItemGrid } from "./items";

async function resizePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5_000_000) {
    throw new RangeError("Choose a JPEG, PNG, or WebP image up to 5 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    const crop = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop, 0, 0, 256, 256);
    return canvas.toDataURL("image/webp", 0.85);
  } finally {
    bitmap.close();
  }
}

function ProfileForm({ user }: { user: CampusUser }) {
  const [preview, setPreview] = useState<string | null>();
  const photo = preview === undefined ? user.photo : preview ?? undefined;
  const [preparing, setPreparing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setPreparing(true);
    setSaved(false);
    setError("");
    try {
      setPreview(await resizePhoto(file));
    } catch (error) {
      setError(error instanceof RangeError ? error.message : "That image could not be opened. Choose a different file.");
    } finally {
      setPreparing(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || preparing) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setSaved(false);
    setError("");
    try {
      data.set("account", user.id);
      if (photo?.startsWith("data:")) {
        const blob = await (await fetch(photo)).blob();
        data.set("avatar", blob, "avatar.webp");
      } else if (!photo && user.photo) {
        data.set("removePhoto", "yes");
      }
      const issue = await saveProfile(data);
      if (issue) setError(issue);
      else { setPreview(undefined); setSaved(true); }
    } catch {
      setError("Couldn’t save your changes. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" className="report-form profile-form" aria-labelledby="profile-contact" onSubmit={save} onChange={() => setSaved(false)}>
      <h2 id="profile-contact">Contact information</h2>
      <div className="profile-photo">
        <Avatar large user={{ ...user, photo }} />
        <div>
          <div className="profile-photo-actions">
            <label className="button button-secondary photo-upload">
              <Camera size={16} /> {preparing ? "Preparing photo…" : "Choose photo"}
              <input type="file" aria-label="Choose a fictional profile photo" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} disabled={preparing || pending} />
            </label>
            {photo && <button type="button" className="text-link" disabled={preparing || pending} onClick={() => { setPreview(null); setSaved(false); }}>Remove photo</button>}
          </div>
          <p>Use a fictional image. Changes apply when you save.</p>
        </div>
      </div>
      <label className="form-field">Full name<input name="name" defaultValue={user.name} required minLength={2} maxLength={80} autoComplete="off" /></label>
      <div className="account-fields">
        <label className="form-field">College email<input type="email" value={user.email} readOnly /></label>
        <label className="form-field">Phone number<input name="phone" type="tel" defaultValue={user.phone} required maxLength={24} autoComplete="off" /></label>
      </div>
      <label className="form-field">Department<input name="department" defaultValue={user.department} required maxLength={80} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {saved && <p className="profile-saved" role="status"><CheckCircle2 size={17} /> Profile saved.</p>}
      <button className="button button-primary" type="submit" disabled={preparing || pending}><Save size={17} /> {pending ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

export function Profile({ user, history }: { user: CampusUser; history: CampusItem[] }) {
  return (
    <>
      <div className="profile-grid">
        <ProfileForm key={user.id} user={user} />
        <section className="profile-campus" aria-labelledby="campus-details">
          <p className="eyebrow"><span /> Campus identity</p>
          <h2 id="campus-details">Campus details</h2>
          <dl>
            <div><dt>Role</dt><dd>{roleLabel(user.role)}</dd></div>
            <div><dt>Department</dt><dd>{user.department || "Not provided"}</dd></div>
            <div><dt>{user.role === "student" ? "Roll number" : "Employee ID"}</dt><dd>{user.campusId || "Not provided"}</dd></div>
          </dl>
        </section>
      </div>
      <section className="profile-history" aria-labelledby="personal-history">
        <div className="section-heading">
          <div><h2 id="personal-history">Your report history</h2><p>Lost and found reports you submitted while signed in.</p></div>
          <Link href="/report" className="text-link"><Plus size={17} /> New report</Link>
        </div>
        {history.length ? <ItemGrid items={history} /> : <div className="empty-state"><ClipboardList size={26} /><h3>No personal reports yet</h3><p>Your first signed-in report will appear here.</p></div>}
      </section>
    </>
  );
}
