import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/session";
import { portal } from "@/lib/supabase/roles";
import { Hero } from "@/components/hero";
import Link from "next/link";

export default async function HomePage() {
  const user = await currentUser();
  if (user) redirect(portal(user.role));
  return <main id="content"><Hero /><section className="container home-browser browser-section">
    <div className="empty-state"><h2>The campus board</h2><p>Log in to browse reports and share an item with your campus.</p>
      <Link className="button button-primary" href="/login">Log in</Link>
    </div>
  </section></main>;
}
