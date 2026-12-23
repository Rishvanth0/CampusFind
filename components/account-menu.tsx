"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { logout } from "@/app/auth-actions";
import { roleLabel, type CampusUser } from "@/lib/supabase/roles";

type MenuUser = Pick<CampusUser, "id" | "email" | "name" | "photo" | "role">;

export function Avatar({ user, large = false }: { user: MenuUser; large?: boolean }) {
  const initials = (user.name || user.email).split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
  return <span className={large ? "avatar avatar-large" : "avatar"} aria-hidden="true">
    {user.photo ? <Image src={user.photo} alt="" width={large ? 72 : 34} height={large ? 72 : 34} unoptimized /> : initials}
  </span>;
}

export function AccountMenu({ user }: { user: MenuUser | null }) {
  const pathname = usePathname();
  if (!user) return <Link href="/login" className="button button-secondary header-login" aria-current={pathname === "/login" ? "page" : undefined}>Log in</Link>;
  return <UserMenu key={pathname + user.id} user={user} />;
}

function UserMenu({ user }: { user: MenuUser }) {
  const [pending, setPending] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !details.current?.contains(event.target)) {
        details.current?.removeAttribute("open");
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  return (
    <details ref={details} className="account-menu" onKeyDown={(event) => {
      if (event.key === "Escape" && details.current?.open) {
        event.stopPropagation();
        details.current.open = false;
        details.current.querySelector("summary")?.focus();
      }
    }}>
      <summary aria-label={`Account menu for ${user.name || user.email}`}><Avatar user={user} /><ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="account-menu-panel">
        <p><strong>{user.name || roleLabel(user.role)}</strong><span>{user.email}</span><span>{roleLabel(user.role)}</span></p>
        {user.role === "faculty_admin" && <Link href="/faculty" onClick={() => details.current?.removeAttribute("open")}><LayoutDashboard size={16} /> Faculty dashboard</Link>}
        <Link href="/profile" onClick={() => details.current?.removeAttribute("open")}><UserRound size={16} /> My profile</Link>
        <button type="button" disabled={pending} onClick={async () => {
          setPending(true);
          try {
            if (!await logout()) throw new Error();
            window.location.replace("/login");
          } catch {
            setPending(false);
            setError("Could not log out. Please try again.");
          }
        }}><LogOut size={16} /> {pending ? "Logging out…" : "Log out"}</button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </details>
  );
}
