import type { Metadata } from "next";
import { AccountLayout } from "@/components/account-layout";

export const metadata: Metadata = { title: "Create an Account" };

export default function RegisterPage() {
  return <AccountLayout register />;
}
