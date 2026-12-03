"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { getAuthClient } from "@/lib/firebase/client";
import { signOut } from "firebase/auth";
import type { SessionUser } from "@/lib/types";
import { ButtonLink } from "./ui/button";

export function AuthButtons({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      try {
        await signOut(getAuthClient());
      } catch {
        // The cookie is already cleared; the client session is secondary.
      }
      router.refresh();
      router.push("/");
    } finally {
      setPending(false);
    }
  }

  if (!user) {
    return (
      <ButtonLink href="/signin" size="sm">
        Sign in
      </ButtonLink>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {user.isMaintainer ? (
        <ButtonLink href="/admin" variant="text" size="sm">
          Admin
        </ButtonLink>
      ) : null}
      <Link
        href="/dashboard"
        className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 text-[13px] text-on-surface-variant transition-colors hover:bg-surface-2 hover:text-on-surface"
      >
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.avatarUrl}
            alt=""
            width={26}
            height={26}
            referrerPolicy="no-referrer"
            className="size-6.5 rounded-full border border-outline-variant object-cover"
          />
        ) : (
          <span className="grid size-6.5 place-items-center rounded-full bg-surface-3 text-[11px] font-medium">
            {user.username.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="hidden max-w-32 truncate sm:inline">{user.username}</span>
      </Link>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={pending}
        aria-label="Sign out"
        title="Sign out"
        className="grid size-9 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-2 hover:text-on-surface disabled:opacity-50"
      >
        <LogOut aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
