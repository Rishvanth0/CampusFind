"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { manageClaim } from "@/app/activity/claim-actions";

export function ClaimForm({ account, item }: { account: string; item: string }) {
  const [error, action, pending] = useActionState(manageClaim, "");
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState("");
  return (
    <form className="report-form claim-form" action={action} aria-busy={pending}>
      <input type="hidden" name="account" value={account} />
      <input type="hidden" name="item" value={item} />
      <input type="hidden" name="action" value="submit" />
      <label className="form-field">Ownership description (at least 10 characters)
        <textarea name="description" value={description} onChange={event => setDescription(event.target.value)} required minLength={10} maxLength={2000} rows={4}
          placeholder="Describe when and where you last had it and how you lost it." />
      </label>
      <label className="form-field">Identifying details (at least 5 characters)
        <textarea name="details" value={details} onChange={event => setDetails(event.target.value)} required minLength={5} maxLength={2000} rows={4}
          placeholder="Describe a hidden mark, an engraving or something inside that isn’t visible in the report." />
      </label>
      <p className="claim-privacy"><LockKeyhole size={17} aria-hidden="true" />
        Only you, the finder and authorized faculty can read these answers. Leave out passwords, access codes and personal contact details.
      </p>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="report-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Submitting…" : "Submit Claim"} <ArrowRight size={16} />
        </button>
        <Link className="text-link" href={"/explore/" + item}>Cancel</Link>
      </div>
    </form>
  );
}

const decisions = {
  approve: ["Approve claim", "Approve this claim and reject the other pending claims? Confirm the physical return separately."],
  reject: ["Reject claim", "Reject this ownership claim?"],
  withdraw: ["Withdraw claim", "Withdraw your pending claim?"],
  return: ["Confirm return", "Have you physically handed the item to the approved claimant? This will mark it returned."],
};

export function ClaimControls({ account, item, claim, view, mode }: {
  account: string; item: string; claim: string; view: string; mode: "review" | "withdraw" | "return";
}) {
  const [error, action, pending] = useActionState(manageClaim, "");
  const options = mode === "review" ? (["approve", "reject"] as const) : [mode];
  return (
    <form action={action} aria-busy={pending}>
      <input type="hidden" name="account" value={account} />
      <input type="hidden" name="claim" value={claim} />
      <input type="hidden" name="item" value={item} />
      <input type="hidden" name="view" value={view} />
      <div className="report-actions">
        {options.map(option => <button key={option} type="submit" name="action" value={option}
          disabled={pending} className={"button " + (option === "approve" || option === "return" ? "button-primary" : "button-secondary")}
          onClick={event => { if (!window.confirm(decisions[option][1])) event.preventDefault(); }}>
          {decisions[option][0]}
        </button>)}
        {pending && <span role="status">Saving…</span>}
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
    </form>
  );
}
