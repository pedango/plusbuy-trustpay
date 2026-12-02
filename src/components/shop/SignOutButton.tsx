"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";

export function SignOutButton({
  className = "btn btn-secondary btn-sm",
  icon = false,
}: {
  className?: string;
  icon?: boolean;
}) {
  const router = useRouter();

  return (
    <button
      className={className}
      type="button"
      onClick={async () => {
        await fetch("/api/shop/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
    >
      {icon ? <LogOut aria-hidden /> : null}
      <span>Sign out</span>
    </button>
  );
}
