import { cn } from "@/lib/utils";
import { variance, type KpiTotals, type ProjectKpi } from "@/lib/dashboard-kpi";

const number = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const percent = (value: number | null) =>
  value === null ? "—" : `${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
const signed = (value: number | null) => (value !== null && value > 0 ? `+${percent(value)}` : percent(value));
const varianceClass = (value: number | null) =>
  value === null ? "text-muted-foreground" : value < 0 ? "text-red-700" : "text-emerald-700";

/** Batang Approved Actual dengan penanda Planned. Pending sengaja tidak digambar di sini. */
function ProgressTrack({ approved, planned }: { approved: number | null; planned: number | null }) {
  const clamp = (v: number | null) => Math.min(100, Math.max(0, v ?? 0));
  return (
    <div
      className="relative h-2.5 rounded-full bg-slate-100"
      role="img"
      aria-label={`Approved Actual ${percent(approved)}, Planned ${percent(planned)}`}
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${clamp(approved)}%` }} />
      {planned !== null && (
        <span className="absolute -inset-y-1 w-0.5 bg-slate-500" style={{ left: `calc(${clamp(planned)}% - 1px)` }} />
      )}
    </div>
  );
}

function KpiCard({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-md border bg-white p-5", className)}>
      <h2 className="text-sm text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

const Big = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-3 font-mono text-3xl font-semibold">{children}</p>
);
const Hint = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-2 text-xs leading-5 text-muted-foreground">{children}</p>
);

interface DashboardKpisProps {
  totals: KpiTotals;
  activeProjects: number;
  totalProjects: number;
  isPortfolio: boolean;
}

export function DashboardKpis({ totals, activeProjects, totalProjects, isPortfolio }: DashboardKpisProps) {
  const basis = isPortfolio
    ? `Rata-rata ${totals.measuredProjects} proyek yang memiliki Work Item`
    : `Tertimbang dari ${totals.workItemCount} Work Item`;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <KpiCard title="Approved Actual vs Planned" className="md:col-span-2">
        <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-2">
          <p className="font-mono text-4xl font-semibold" data-testid="kpi-approved">
            {percent(totals.approvedPercent)}
          </p>
          <dl className="flex gap-8 text-xs text-muted-foreground">
            <div>
              <dt>Planned</dt>
              <dd className="font-mono text-base font-semibold text-foreground" data-testid="kpi-planned">
                {percent(totals.plannedPercent)}
              </dd>
            </div>
            <div>
              <dt>Variance</dt>
              <dd className={cn("font-mono text-base font-semibold", varianceClass(totals.variancePercent))}>
                {signed(totals.variancePercent)}
              </dd>
            </div>
          </dl>
        </div>
        <div className="mt-4">
          <ProgressTrack approved={totals.approvedPercent} planned={totals.plannedPercent} />
        </div>
        <Hint>
          {totals.approvedPercent === null
            ? "Belum ada Work Item, jadi progress belum bisa dihitung."
            : `${basis}. Garis tegak menandai Planned.`}
        </Hint>
      </KpiCard>

      <KpiCard title="Pending Review" className="border-amber-300 bg-amber-50/50">
        <p className="mt-3 font-mono text-3xl font-semibold text-amber-900" data-testid="kpi-pending">
          {percent(totals.pendingPercent)}
        </p>
        <Hint>{totals.pendingEntries} entri menunggu keputusan. Tidak termasuk Approved Actual.</Hint>
      </KpiCard>

      <KpiCard title="Proyek aktif">
        <Big>{activeProjects}</Big>
        <Hint>Dari {totalProjects} proyek yang bisa Anda akses</Hint>
      </KpiCard>

      <KpiCard title="Manhour">
        <Big>{number(totals.manhours)}</Big>
        <Hint>Total jam regular dan overtime personel</Hint>
      </KpiCard>
      <KpiCard title="POB">
        <Big>{totals.activePersonnel}</Big>
        <Hint>Personel berstatus aktif di site</Hint>
      </KpiCard>
      <KpiCard title="Pending inspeksi">
        <Big>{totals.pendingInspections}</Big>
        <Hint>Scaffolding, insulasi, dan RFI yang menunggu hasil</Hint>
      </KpiCard>
      <KpiCard title="Punch List terbuka">
        <Big>{totals.openPunch}</Big>
        <Hint>
          <span className={cn(totals.catAOpen > 0 && "font-semibold text-red-700")}>{totals.catAOpen} Cat A</span>,{" "}
          {totals.overduePunch} lewat tenggat
        </Hint>
      </KpiCard>
    </div>
  );
}

export function PortfolioTable({ rows }: { rows: ProjectKpi[] }) {
  return (
    <section className="overflow-hidden rounded-md border bg-white">
      <h2 className="border-b px-5 py-3 text-sm font-semibold">Progress per proyek</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="px-5 py-2.5 font-medium">Proyek</th>
              <th className="w-48 px-4 py-2.5 font-medium">Approved vs Planned</th>
              <th className="px-4 py-2.5 text-right font-medium">Approved</th>
              <th className="px-4 py-2.5 text-right font-medium">Planned</th>
              <th className="px-4 py-2.5 text-right font-medium">Variance</th>
              <th className="bg-amber-50 px-4 py-2.5 text-right font-medium text-amber-900">Pending</th>
              <th className="px-4 py-2.5 text-right font-medium">Manhour</th>
              <th className="px-4 py-2.5 text-right font-medium">Inspeksi</th>
              <th className="px-5 py-2.5 text-right font-medium">Punch</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const gap = variance(row.approvedPercent, row.plannedPercent);
              return (
                <tr key={row.projectId}>
                  <td className="px-5 py-3">
                    <p className="font-mono text-xs font-semibold">{row.code}</p>
                    <p className="text-xs text-muted-foreground">{row.name}</p>
                  </td>
                  <td className="px-4 py-3">
                    <ProgressTrack approved={row.approvedPercent} planned={row.plannedPercent} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{percent(row.approvedPercent)}</td>
                  <td className="px-4 py-3 text-right font-mono">{percent(row.plannedPercent)}</td>
                  <td className={cn("px-4 py-3 text-right font-mono", varianceClass(gap))}>{signed(gap)}</td>
                  <td className="bg-amber-50/50 px-4 py-3 text-right font-mono text-amber-900">{percent(row.pendingPercent)}</td>
                  <td className="px-4 py-3 text-right font-mono">{number(row.manhours)}</td>
                  <td className="px-4 py-3 text-right font-mono">{row.pendingInspections}</td>
                  <td className="px-5 py-3 text-right font-mono">{row.openPunch}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
