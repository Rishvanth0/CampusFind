"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changeReport } from "@/app/report/actions";

export function ReportControls({ account, id, version }: { account: string; id: string; version: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (pending || !window.confirm("Delete this report and its photo? This cannot be undone.")) return;
    const form = new FormData();
    form.set("action", "delete");
    form.set("id", id);
    form.set("version", version);
    form.set("account", account);
    setPending(true);
    try {
      const result = await changeReport(form);
      if ("destination" in result) {
        router.replace(result.destination);
        return;
      }
      setError(result.error);
    } catch {
      setError("Couldn’t confirm deletion. Reload to check the report.");
    }
    setPending(false);
  }

  return <div className="report-actions">
    <Link className="button button-secondary" href={`/report?edit=${id}`}>Edit report</Link>
    <button className="text-link" type="button" disabled={pending} onClick={remove}>{pending ? "Deleting…" : "Delete report"}</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}
