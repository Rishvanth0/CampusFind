import type { Metadata } from "next";
import { ItemDetail } from "@/components/items";
import { canManage, report } from "@/lib/reports";
import { requireUser } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Item details" };

export default async function ItemPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ updated?: string; cleanup?: string }>;
}) {
  const user = await requireUser();
  const item = await report((await params).id);
  const { updated, cleanup } = await searchParams;
  return <ItemDetail item={item} manager={item && canManage(user, item) ? user.id : undefined}
    updated={updated === "1"} cleanup={cleanup === "1"} />;
}
