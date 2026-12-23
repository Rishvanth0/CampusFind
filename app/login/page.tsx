import type { Metadata } from "next";
import { AccountLayout } from "@/components/account-layout";

export const metadata: Metadata = { title: "Log In" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ created?: string; required?: string }> }) {
  const { created, required } = await searchParams;
  return <AccountLayout required={required === "1"} created={created === "1"} />;
}
