import Image from "next/image";
import { AccountForm } from "./account-form";
import { currentUser } from "@/lib/supabase/session";
import { portal } from "@/lib/supabase/roles";
import { redirect } from "next/navigation";

export async function AccountLayout({ register = false, created = false, required = false }: { register?: boolean; created?: boolean; required?: boolean }) {
  const user = await currentUser();
  if (user) redirect(portal(user.role));
  return (
    <main id="content" className="container account-page">
      <div className="account-art">
        <Image src="/images/campus-essentials.webp" alt="" fill sizes="(max-width: 700px) 100vw, 45vw" />
      </div>
      <section className="account-panel" aria-labelledby="account-heading">
        <div className="page-heading">
          <p className="eyebrow"><span /> CampusFind</p>
          <h1 id="account-heading">{register ? "Create an account" : "Welcome back"}</h1>
          <p>{register ? "Register with your @student.ac.in email. Faculty accounts are created by an administrator." : "Log in to view your profile and personal report history."}</p>
        </div>
        {required && <p className="notice" role="status">Log in with a verified campus account to continue.</p>}
        <AccountForm register={register} created={created} />
        <p className="account-note">Use a unique password for your campus account.</p>
      </section>
    </main>
  );
}
