import Link from "next/link";
import { ArrowLeft, Compass, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface OutOfScopeNoticeProps {
  moduleName: string;
  proposalRef: string;
  explanation: string;
  recommendedHref: string;
  recommendedLabel: string;
}

export function OutOfScopeNotice({
  moduleName,
  proposalRef,
  explanation,
  recommendedHref,
  recommendedLabel,
}: OutOfScopeNoticeProps) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          ESTIMA / Batasan Ruang Lingkup Capstone
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold text-foreground">{moduleName}</h1>
      </div>

      <section className="rounded-md border border-amber-200 bg-white p-6 md:p-8">
        <div className="flex items-start gap-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-700">
            <Compass className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              Fase Pengembangan Lanjutan · {proposalRef}
            </span>
            <h2 className="mt-3 text-base font-semibold text-foreground">
              Modul {moduleName} berada di luar ruang lingkup fokus Fase Capstone
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {explanation}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button asChild size="sm">
                <Link href={recommendedHref}>
                  {recommendedLabel}
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard">
                  <ArrowLeft className="size-4" />
                  Kembali ke Dashboard
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
