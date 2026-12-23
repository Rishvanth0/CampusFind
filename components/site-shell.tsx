"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, Menu, Plus, ScanSearch, X } from "lucide-react";
import { portal, type CampusUser } from "@/lib/supabase/roles";
import { AccountMenu } from "./account-menu";

const links = [
  ["Home", "/"], ["Explore Items", "/explore"], ["Report an Item", "/report"],
  ["Campus Map", "/map"], ["My Activity", "/activity"],
];

function Brand() {
  return <Link href="/" className="brand"><span className="brand-icon"><ScanSearch size={21} /></span>Campus<span>Find</span></Link>;
}

export function Header({ user }: { user: Pick<CampusUser, "id" | "email" | "name" | "photo" | "role"> | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        <nav id="site-navigation" className={open ? "navigation is-open" : "navigation"} aria-label="Main navigation">
          {links.map(([label, path]) => {
            const href = user && path === "/" ? portal(user.role) : path;
            const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
            return <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>{href === "/faculty" ? "Dashboard" : label}</Link>;
          })}
        </nav>
        <div className="header-controls">
          <Link href="/report" className="button button-primary header-action" onClick={() => setOpen(false)}><Plus size={17} /> New Report</Link>
          <AccountMenu user={user} />
          <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="site-navigation" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Brand />
        <p>A fictional campus lost-and-found project.</p>
        <Link className="text-link" href="/explore">Explore Items <ArrowUpRight size={16} /></Link>
      </div>
    </footer>
  );
}
