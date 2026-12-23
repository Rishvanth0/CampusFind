"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { categories, locations, photoError, photoTypes, type CampusItem, type Status } from "@/lib/items";
import { changeReport } from "@/app/report/actions";

export function ReportForm({ initialStatus, account, item }: {
  initialStatus: Status; account: string; item?: CampusItem;
}) {
  const router = useRouter();
  const submitting = useRef(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [status, setStatus] = useState(item?.status ?? initialStatus);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<{ file: File; url: string }>();
  const [removed, setRemoved] = useState(false);
  const preview = selected?.url ?? (removed ? undefined : item?.image);
  const hasPhoto = !!selected || (!removed && item?.hasPhoto);

  useEffect(() => () => {
    if (selected) URL.revokeObjectURL(selected.url);
  }, [selected]);

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const issue = photoError(file);
    if (!unconfirmed) setError(issue ?? "");
    if (!issue) setSelected({ file, url: URL.createObjectURL(file) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || unconfirmed) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      form.set("account", account);
      if (item) {
        form.set("id", item.id);
        form.set("version", item.updatedAt);
      }
      if (selected) form.set("photo", selected.file);
      else if (removed) form.set("removePhoto", "yes");

      const result = await changeReport(form);
      if ("destination" in result) {
        // Keep the Next.js document alive while it finishes the action response.
        router.replace(result.destination);
        return;
      }
      setUnconfirmed(!!result.unconfirmed);
      setError(result.error);
    } catch {
      setUnconfirmed(true);
      setError("The connection was interrupted. Check whether the report was saved before submitting again.");
    }
    submitting.current = false;
    setPending(false);
  }

  return (
    <form className="report-form" aria-busy={pending} onSubmit={submit}>
      <fieldset>
        <legend>Report type</legend>
        <div className="report-options">
          {(["Lost", "Found"] as const).map((option) => (
            <label className="report-option" key={option}>
              <input type="radio" name="type" value={option} checked={status === option} onChange={() => setStatus(option)} />
              {option === "Lost" ? <Search size={18} /> : <Plus size={18} />} Report {option}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="form-field">Item name<input name="title" defaultValue={item?.title} required maxLength={80} placeholder="e.g. Green canvas backpack" /></label>
      <div className="form-row">
        <label className="form-field">Category<select name="category" defaultValue={item?.category ?? ""} required><option value="" disabled>Select a category</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label className="form-field">Campus location<select name="location" defaultValue={item?.location ?? ""} required><option value="" disabled>Select a location</option>{locations.map(name => <option key={name}>{name}</option>)}</select></label>
      </div>
      <label className="form-field">Date {status.toLowerCase()}<input name="date" defaultValue={item?.date} required type="date" /></label>
      <label className="form-field">Description<textarea name="description" defaultValue={item?.description} required maxLength={700} rows={4} placeholder="Describe the item and where you last saw or found it." /></label>
      <fieldset className="report-photo">
        <legend>Item photo (optional)</legend>
        {preview ? <Image className="report-preview" unoptimized src={preview} alt="Selected item preview" width={600} height={300}
          onError={() => {
            if (selected) setSelected(undefined);
            setError("Photo preview unavailable. Choose a different image or reload the page.");
          }} /> : hasPhoto && <p>Photo preview unavailable</p>}
        <div className="report-actions">
          {(!item || account === item.ownerId) && <label className="button button-secondary photo-upload">
            <Camera size={16} /> {hasPhoto ? "Replace photo" : "Choose photo"}
            <input type="file" accept={photoTypes.join(",")} onChange={choosePhoto} disabled={pending} />
          </label>}
          {hasPhoto && <button type="button" disabled={pending} className="text-link" onClick={() => {
            setSelected(undefined);
            setRemoved(true);
            if (!unconfirmed) setError("");
          }}>Remove photo</button>}
        </div>
        <p>{item && item.ownerId !== account ? "Only the original reporter can upload a replacement." : "JPEG, PNG or WebP up to 5 MB."}</p>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      {unconfirmed && <Link href={item ? "/explore/" + item.id : "/activity"} className="text-link">
        {item ? "Check this report" : "Check My Activity"}
      </Link>}
      <div className="report-actions">
        <button type="submit" disabled={pending || unconfirmed} className="button button-primary">
          {pending ? (selected ? "Uploading and saving…" : "Saving…") : item ? "Save changes" : "Publish report"} <ArrowRight size={17} />
        </button>
        {item && <Link href={`/explore/${item.id}`} className="text-link">Cancel</Link>}
      </div>
    </form>
  );
}
