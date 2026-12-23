import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/session";
import { reports } from "@/lib/reports";
import { Profile } from "@/components/profile";

export const metadata: Metadata = { title: "My Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <main id="content" className="container inner-page">
      <div className="page-heading"><h1>My profile</h1><p>Manage your contact details and view your reports.</p></div>
      <Profile user={user} history={await reports(user.id)} />
    </main>
  );
}
