"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { authenticate } from "@/app/auth-actions";

function PasswordField({ register, confirm = false }: { register: boolean; confirm?: boolean }) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? "confirmation" : "password";
  return (
    <div className="form-field">
      <label htmlFor={name}>{confirm ? "Confirm password" : "Password"}</label>
      <div className="password-field">
        <input id={name} name={name} type={visible ? "text" : "password"} required minLength={register ? 8 : undefined} maxLength={128}
          autoComplete={register ? "new-password" : "current-password"} placeholder={register && !confirm ? "At least 8 characters" : undefined} />
        <button type="button" aria-label={`${visible ? "Hide" : "Show"} ${confirm ? "password confirmation" : "password"}`} aria-controls={name} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  );
}

export function AccountForm({ register, created }: { register: boolean; created?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const result = await authenticate(data, register);
      if (result.destination) {
        window.location.replace(result.destination);
        return;
      }
      setError(result.error ?? "Please try again.");
    } catch {
      setError("Couldn’t connect to CampusFind. Please try again.");
    }
    setPending(false);
  }

  return (
    <>
      {created && <p className="notice" role="status"><CheckCircle2 size={19} /> Check your email for a confirmation link before logging in.</p>}
      <form method="post" className="account-form" onSubmit={submit}>
        {register && <label className="form-field">Full name<input name="name" placeholder="Alex Morgan" required minLength={2} maxLength={80} autoComplete="off" /></label>}
        <div className={register ? "account-fields" : undefined}>
          <label className="form-field">College email<input type="email" name="email" placeholder="alex@student.ac.in" required maxLength={140} autoComplete="off" /></label>
          {register && <label className="form-field">Phone number<input name="phone" type="tel" placeholder="202-555-0142" required maxLength={24} autoComplete="off" /></label>}
        </div>
        {register && <>
          <div className="account-fields">
            <label className="form-field">Department<input name="department" placeholder="e.g. Architecture" required maxLength={80} autoComplete="off" /></label>
            <label className="form-field">Roll number<input name="campusId" placeholder="e.g. ST-1024" required minLength={2} maxLength={40} autoComplete="off" /></label>
          </div>
        </>}
        <div className={register ? "account-fields" : undefined}><PasswordField register={register} />{register && <PasswordField register confirm />}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? (register ? "Creating account…" : "Logging in…") : (register ? "Create student account" : "Log in")} <ArrowRight size={17} /></button>
      </form>
      <p className="account-switch">{register ? "Already have an account?" : "New to CampusFind?"} <Link className="text-link" href={register ? "/login" : "/register"}>{register ? "Log in" : "Create an account"}</Link></p>
    </>
  );
}
