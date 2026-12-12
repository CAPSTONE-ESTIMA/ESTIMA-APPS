"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, Inbox, Loader2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reviewProgressAction } from "./actions";
import {
  OVERRUN_CLASSIFICATION_LABELS,
  PROGRESS_APPROVER_LABELS,
  type ProgressEntryRecord,
  type ProgressRuleView,
} from "./schema";

interface ProgressReviewQueueProps {
  projectId: string;
  entries: ProgressEntryRecord[];
  rule: ProgressRuleView;
  canReview: boolean;
  onDecided: (message: string) => void;
}

export function ProgressReviewQueue({ projectId, entries, rule, canReview, onDecided }: ProgressReviewQueueProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const queue = entries.filter((e) => e.status === "submitted");
  const approverLabel = PROGRESS_APPROVER_LABELS[rule.progressApproverRole];

  function decide(entry: ProgressEntryRecord, decision: "approved" | "returned") {
    setError(null);
    if (decision === "returned" && notes.trim().length < 3) {
      setError("Catatan review wajib diisi minimal 3 karakter saat mengembalikan progress.");
      return;
    }
    setBusyId(entry.id);
    startTransition(async () => {
      const res = await reviewProgressAction(projectId, entry.id, {
        decision,
        reviewNotes: decision === "returned" ? notes : null,
      });
      setBusyId(null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReturning(null);
      setNotes("");
      onDecided(
        decision === "approved"
          ? `Progress ${entry.itemCode} (${entry.qtyThisPeriod} ${entry.uom}) disetujui dan masuk Approved Actual.`
          : `Progress ${entry.itemCode} dikembalikan ke pengaju.`
      );
      router.refresh();
    });
  }

  return (
    <section className="overflow-hidden rounded-md border border-blue-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/60 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Antrian Review Progress <span className="font-mono text-blue-700">({queue.length})</span>
          </h3>
          <p className="text-xs text-muted-foreground">
            Keputusan dipegang oleh {approverLabel} sesuai calculation rule proyek.
          </p>
        </div>
        {!canReview && queue.length > 0 && (
          <span className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">
            Hanya {approverLabel} yang dapat memutuskan
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {queue.length === 0 ? (
        <div className="flex items-center gap-3 px-4 py-6 text-sm text-muted-foreground">
          <Inbox className="size-5 text-slate-400" />
          Tidak ada pengajuan yang menunggu review.
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {queue.map((entry) => {
            const busy = isPending && busyId === entry.id;
            return (
              <li key={entry.id} className="space-y-3 px-4 py-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-900">
                        {entry.itemCode}
                      </span>
                      <span className="font-mono text-xs text-slate-600">
                        {entry.periodLabel} · {entry.entryDate}
                      </span>
                      {entry.overrunClassification !== "none" && (
                        <span className="inline-flex rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                          Overrun · {OVERRUN_CLASSIFICATION_LABELS[entry.overrunClassification]}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-foreground">{entry.workItemDescription}</p>
                    <p className="font-mono text-xs text-slate-700">
                      Qty diajukan: <strong>{entry.qtyThisPeriod} {entry.uom}</strong> · Contract {entry.contractQty} {entry.uom}
                    </p>
                    {entry.remarks && <p className="text-xs text-muted-foreground">“{entry.remarks}”</p>}
                    <p className="text-[11px] text-muted-foreground">Diajukan oleh {entry.submittedByName ?? "—"}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.evidenceUrl ? (
                      <a
                        href={entry.evidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-slate-50"
                      >
                        Evidence <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">Tanpa evidence</span>
                    )}
                    {canReview && (
                      <>
                        <Button size="sm" disabled={isPending} onClick={() => decide(entry, "approved")}>
                          {busy && returning !== entry.id ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                          Setujui
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => {
                            setError(null);
                            setNotes("");
                            setReturning(returning === entry.id ? null : entry.id);
                          }}
                        >
                          <Undo2 className="size-3.5" />
                          Kembalikan
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {canReview && returning === entry.id && (
                  <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-amber-900">Catatan review (wajib, min. 3 karakter)</span>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        autoFocus
                        className="w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                        placeholder="Mis. evidence foto tidak menunjukkan area SCF-012"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" disabled={isPending} onClick={() => setReturning(null)}>
                        Batal
                      </Button>
                      <Button size="sm" disabled={isPending || notes.trim().length < 3} onClick={() => decide(entry, "returned")}>
                        {busy && <Loader2 className="size-3.5 animate-spin" />}
                        Kirim Pengembalian
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
