import type { Metadata } from "next";
import { Footer, Header } from "@/components/site-shell";
import { currentUser } from "@/lib/supabase/session";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CampusFind | Campus lost and found", template: "%s | CampusFind" },
  description: "Find what you’ve lost and return what you’ve found around campus.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#content">Skip to content</a>
        <Header user={user && {
          id: user.id, name: user.name, email: user.email, photo: user.photo, role: user.role,
        }} />
        {children}
        <Footer />
      </body>
    </html>
  );
}
