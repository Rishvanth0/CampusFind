import { requireUser } from "@/lib/supabase/session";
import { Hero } from "@/components/hero";
import { Board } from "@/components/board";

export const metadata = { title: "Student portal" };

export default async function StudentPortal() {
  await requireUser("student");
  return <main id="content"><Hero label="Student portal" /><Board home /></main>;
}
