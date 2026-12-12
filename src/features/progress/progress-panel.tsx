"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, ClipboardCheck, ExternalLink, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { computeCanonicalProgress, type WorkItemProgressResult } from "@/lib/progress-engine";
import type { ProjectSummary } from "@/features/project/schema";
import type { WorkItemRecord } from "@/features/wbs/schema";
import {
  OVERRUN_CLASSIFICATION_LABELS,
  PROGRESS_STATUS_META,
  PROGRESS_SUBMIT_ROLES,
  type ProgressEntryRecord,
  type ProgressRuleView,
} from "./schema";
import { ProgressSubmitModal } from "./progress-submit-modal";
import { ProgressReviewQueue } from "./progress-review-queue";

interface ProgressPanelProps {
  activeProject: ProjectSummary;
  workItems: WorkItemRecord[];
  entries: ProgressEntryRecord[];
  rule: ProgressRuleView;
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <section className={cn("rounded-md border bg-white p-5", tone ?? "border-border")}>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</h3>
      <p className="mt-3 font-mono text-3xl font-semibold text-foreground">{value}</p>
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </section>
  );
}

export function ProgressPanel({ activeProject, workItems, entries, rule }: ProgressPanelProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState<WorkItemProgressResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      computeCanonicalProgress(
        workItems.map((w) => ({
          id: w.id,
          itemCode: w.itemCode,
          description: w.description,
          uom: w.uom,
          contractQty: w.contractQty,
          weightFactor: w.weightFactor,
          plannedQtyToDate: w.plannedQtyToDate,
        })),
        entries.map((e) => ({
          workItemId: e.workItemId,
          periodLabel: e.periodLabel,
          entryDate: e.entryDate,
          qtyThisPeriod: e.qtyThisPeriod,
          status: e.status,
        })),
        rule.weightBasis
      ),
    [workItems, entries, rule.weightBasis]
  );

  const statusByItem = useMemo(() => new Map(workItems.map((w) => [w.id, w.status])), [workItems]);
  const canSubmit = (PROGRESS_SUBMIT_ROLES as readonly string[]).includes(activeProject.role);
  const canReview = activeProject.role === rule.progressApproverRole;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-t border-border pt-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / {activeProject.code} / Progress Work Item
          </p>
          <h2 className="mt-1.5 text-xl font-semibold text-foreground">Pengajuan Progress &amp; Evidence</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Realisasi kuantitas per Work Item. Pengajuan berstatus <em>Diajukan</em> dan baru masuk Approved Actual
            setelah ditinjau {rule.progressApproverRole === "manager" ? "Project Manager" : "Project Control"}.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Approved Actual" value={`${summary.approvedActualPercent}%`} hint="Hanya entri yang disetujui" tone="border-emerald-200" />
        <Kpi label="Pending Review" value={`${summary.pendingPercent}%`} hint="Entri berstatus Diajukan" tone="border-blue-200" />
        <Kpi label="Planned to Date" value={`${summary.plannedPercent}%`} hint={`Bobot: ${rule.weightBasis === "contract_qty" ? "Contract Qty" : "Weight Factor"}`} />
      </div>

      {feedback && (
        <div role="status" className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-medium underline">
            Tutup
          </button>
        </div>
      )}

      <ProgressReviewQueue
        projectId={activeProject.id}
        entries={entries}
        rule={rule}
        canReview={canReview}
        onDecided={setFeedback}
      />

      {workItems.length === 0 ? (
        <section className="rounded-md border border-border bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <ClipboardCheck className="size-6" />
          </div>
          <h3 className="text-base font-semibold">Belum ada Work Item</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Progress diajukan per Work Item. Tambahkan Work Item pada modul WBS terlebih dahulu.
          </p>
          <Button asChild className="mt-5" variant="outline">
            <Link href="/wbs">
              Buka WBS &amp; Work Items <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        </section>
      ) : (
        <div className="overflow-hidden rounded-md border border-border bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Work Item</th>
                  <th className="px-4 py-3 text-right">Contract Qty</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary.items.map((item) => {
                  const onHold = statusByItem.get(item.workItemId) === "on_hold";
                  return (
                    <tr key={item.workItemId} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3.5 align-top">
                        <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-900">
                          {item.itemCode}
                        </span>
                        {item.isProjectedOverrun && (
                          <span className="ml-1.5 inline-flex rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                            {item.isOverrun ? "Overrun" : "Proyeksi Overrun"}
                          </span>
                        )}
                        <p className="mt-1 text-foreground">{item.description}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top font-mono text-xs">
                        {item.contractQty} {item.uom}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top font-mono text-xs font-semibold text-emerald-700">
                        {item.cumulativeApproved}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top font-mono text-xs text-blue-700">
                        {item.pendingQty}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        <div className="w-36 space-y-1">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="text-slate-500">P: {item.plannedPercent}%</span>
                            <span className="font-semibold">A: {item.approvedProgressPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={cn("h-full rounded-full", item.isOverrun ? "bg-red-500" : "bg-emerald-500")}
                              style={{ width: `${Math.min(100, item.approvedProgressPercent)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                        {canSubmit && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={onHold}
                            title={onHold ? "Work Item sedang On Hold" : undefined}
                            onClick={() => setSubmitting(item)}
                          >
                            <Send className="size-3.5" />
                            Ajukan
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <div className="overflow-hidden rounded-md border border-border bg-white">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Riwayat Pengajuan</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Work Item</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Evidence</th>
                  <th className="px-4 py-3">Diajukan oleh</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {entries.map((entry) => {
                  const meta = PROGRESS_STATUS_META[entry.status];
                  return (
                    <tr key={entry.id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">
                        <p className="font-semibold">{entry.periodLabel}</p>
                        <p className="text-muted-foreground">{entry.entryDate}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-semibold">{entry.itemCode}</span>
                        {entry.overrunClassification !== "none" && (
                          <span className="ml-1.5 inline-flex rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                            Overrun · {OVERRUN_CLASSIFICATION_LABELS[entry.overrunClassification]}
                          </span>
                        )}
                        {entry.remarks && <p className="mt-0.5 text-xs text-muted-foreground">{entry.remarks}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs">
                        {entry.qtyThisPeriod} {entry.uom}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {entry.evidenceUrl ? (
                          <a
                            href={entry.evidenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                          >
                            Lihat <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {entry.submittedByName ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex rounded border px-2 py-0.5 text-xs font-medium", meta.badgeClass)}>
                          {meta.label}
                        </span>
                        {entry.reviewNotes && (
                          <p className="mt-1 max-w-[220px] text-[11px] text-amber-800">{entry.reviewNotes}</p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {submitting && (
        <ProgressSubmitModal
          key={submitting.workItemId}
          projectId={activeProject.id}
          item={submitting}
          rule={rule}
          onClose={() => setSubmitting(null)}
          onSuccess={(message) => {
            setFeedback(message);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
