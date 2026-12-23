import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { modules, type ModuleIconName } from "@/config/modules";

/** Tampilan saat URL modul dibuka oleh role yang tidak punya akses (Matriks RACI). */
export function ModuleAccessDenied({ slug, projectCode }: { slug: ModuleIconName; projectCode: string }) {
  const name = modules.find((m) => m.slug === slug)?.name ?? slug;
  return (
    <section className="rounded-md border border-border bg-white p-8 text-center md:p-12">
      <div className="mx-auto flex size-11 items-center justify-center rounded-md bg-slate-100 text-slate-600">
        <LockKeyhole className="size-5" />
      </div>
      <h1 className="mt-4 text-xl font-semibold text-foreground">Akses modul ditolak</h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        Role Anda di proyek {projectCode} tidak memiliki akses ke modul {name}. Hubungi Project Manager bila Anda
        membutuhkannya.
      </p>
      <Button asChild variant="outline" size="sm" className="mt-5">
        <Link href="/dashboard">Kembali ke Dashboard</Link>
      </Button>
    </section>
  );
}
