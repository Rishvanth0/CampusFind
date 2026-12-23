import { requireUser } from "@/lib/supabase/session";
import { Hero } from "@/components/hero";
import { Board } from "@/components/board";

export const metadata = { title: "Faculty dashboard" };

export default async function FacultyPortal() {
  await requireUser("faculty_admin");
  return <main id="content"><Hero label="Faculty portal" faculty /><Board home /></main>;
}
