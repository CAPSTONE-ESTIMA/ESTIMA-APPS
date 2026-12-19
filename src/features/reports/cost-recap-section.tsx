import Link from "next/link";
import { Info, Lock, Package, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { COST_NOT_AVAILABLE_LABEL, formatIdr, type ResourceCostRecap } from "@/lib/cost-recap";
import { MANPOWER_TRADE_META, type ManpowerTrade } from "@/features/manpower/schema";
import { MATERIAL_CATEGORY_META, type MaterialCategory } from "@/features/materials/schema";

interface CostRecapSectionProps {
  recap: ResourceCostRecap;
  /** Link ke konfigurasi proyek, hanya untuk Project Manager. */
  settingsHref?: string | null;
}

function CostValue({ value, className }: { value: number | null; className?: string }) {
  return (
    <span className={cn(value === null ? "italic text-amber-700" : "text-foreground", className)}>
      {formatIdr(value)}
    </span>
  );
}

function num(value: number) {
  return value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

/** Rekapitulasi Ringkas Biaya Manpower & Material — baca-saja, non-accounting (UC-18 / SCRUM-69). */
export function CostRecapSection({ recap, settingsHref }: CostRecapSectionProps) {
  const { manpower, material } = recap;

  return (
    <section className="rounded-md border border-border bg-white p-6 print:break-inside-avoid" aria-labelledby="cost-recap-heading">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 id="cost-recap-heading" className="text-base font-semibold text-foreground">
            Rekapitulasi Ringkas Biaya Sumber Daya
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Manpower = manhour × tarif/jam · Material = qty issued × valuasi default/unit. Estimasi operasional, bukan
            laporan akuntansi.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
          <Lock className="size-3" />
          Baca-saja
        </span>
      </div>

      {recap.missingRates.length > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <p>
            Tarif {recap.missingRates.map((r) => (r === "manpower" ? "manpower / jam" : "valuasi material / unit")).join(" dan ")}{" "}
            belum diisi, sehingga biayanya ditandai &quot;{COST_NOT_AVAILABLE_LABEL}&quot; (tidak dianggap nol).
            {settingsHref && (
              <>
                {" "}
                <Link href={settingsHref} className="font-semibold underline print:hidden">
                  Isi basis tarif di konfigurasi proyek
                </Link>
              </>
            )}
          </p>
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div className="rounded border border-slate-200 bg-slate-50/70 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
            <Users className="size-3.5" /> Biaya Manpower
          </p>
          <p className="mt-2 font-mono text-xl font-semibold">
            <CostValue value={manpower.cost} />
          </p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {num(manpower.manhours)} jam × {manpower.hourlyRate === null ? "tarif —" : `${formatIdr(manpower.hourlyRate)}/jam`}
          </p>
        </div>
        <div className="rounded border border-slate-200 bg-slate-50/70 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
            <Package className="size-3.5" /> Biaya Material
          </p>
          <p className="mt-2 font-mono text-xl font-semibold">
            <CostValue value={material.cost} />
          </p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {num(material.qtyIssued)} unit issued × {material.unitRate === null ? "valuasi —" : `${formatIdr(material.unitRate)}/unit`}
          </p>
        </div>
        <div className="rounded border border-blue-200 bg-blue-50/50 p-4">
          <p className="text-xs font-semibold uppercase text-blue-700">Total Biaya Sumber Daya</p>
          <p className="mt-2 font-mono text-xl font-semibold">
            <CostValue value={recap.totalCost} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {recap.totalCost === null && recap.availableCost > 0
              ? `Parsial (tarif tersedia saja): ${formatIdr(recap.availableCost)}`
              : "Manpower + material"}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Manpower per Trade</h3>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-slate-50 font-semibold uppercase text-slate-600">
                <th className="px-3 py-2">Trade</th>
                <th className="px-3 py-2 text-right">Org</th>
                <th className="px-3 py-2 text-right">Reg</th>
                <th className="px-3 py-2 text-right">OT</th>
                <th className="px-3 py-2 text-right">Biaya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {manpower.lines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center font-sans text-muted-foreground">
                    Belum ada data manpower.
                  </td>
                </tr>
              ) : (
                manpower.lines.map((line) => (
                  <tr key={line.trade}>
                    <td className="px-3 py-2 font-sans">
                      {MANPOWER_TRADE_META[line.trade as ManpowerTrade]?.label ?? line.trade}
                    </td>
                    <td className="px-3 py-2 text-right">{line.headcount}</td>
                    <td className="px-3 py-2 text-right">{num(line.regularHours)}</td>
                    <td className="px-3 py-2 text-right">{num(line.overtimeHours)}</td>
                    <td className="px-3 py-2 text-right">
                      <CostValue value={line.cost} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Material Issued</h3>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-slate-50 font-semibold uppercase text-slate-600">
                <th className="px-3 py-2">Material</th>
                <th className="px-3 py-2">Kategori</th>
                <th className="px-3 py-2 text-right">Qty Issued</th>
                <th className="px-3 py-2 text-right">Biaya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {material.lines.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-muted-foreground">
                    Belum ada material yang di-issue.
                  </td>
                </tr>
              ) : (
                material.lines.map((line) => (
                  <tr key={line.materialCode}>
                    <td className="px-3 py-2">
                      <span className="font-mono font-semibold">{line.materialCode}</span>
                      <span className="block text-muted-foreground">{line.name}</span>
                    </td>
                    <td className="px-3 py-2">
                      {MATERIAL_CATEGORY_META[line.category as MaterialCategory]?.label ?? line.category}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {num(line.qtyIssued)} {line.unit}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      <CostValue value={line.cost} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
