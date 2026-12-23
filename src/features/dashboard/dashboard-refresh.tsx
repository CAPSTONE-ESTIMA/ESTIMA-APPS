"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const REFRESH_MS = 60_000;

/** Memuat ulang data Dashboard tiap menit selama tab terlihat, dan sekali saat tab dibuka lagi. */
export function DashboardRefresh({ updatedAt }: { updatedAt: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") startTransition(() => router.refresh());
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);

  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span>Diperbarui {updatedAt} WIB</span>
      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={() => startTransition(() => router.refresh())}
      >
        <RefreshCw className={cn("size-3.5", isPending && "animate-spin")} />
        Perbarui
      </Button>
    </div>
  );
}
