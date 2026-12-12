"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Ban, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorkItemProgressResult } from "@/lib/progress-engine";
import { evaluateOverrun } from "@/lib/progress-overrun";
import { submitProgressAction } from "./actions";
import {
  OVERRUN_CLASSIFICATION_LABELS,
  overrunClassificationValues,
  progressEntryInputSchema,
  type ParsedProgressEntryInput,
  type ProgressEntryInput,
  type ProgressRuleView,
} from "./schema";

interface ProgressSubmitModalProps {
  projectId: string;
  item: WorkItemProgressResult;
  rule: ProgressRuleView;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const inputClass =
  "h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none";

function defaultPeriodLabel(date: Date) {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `W${String(week).padStart(2, "0")}-${target.getUTCFullYear()}`;
}

export function ProgressSubmitModal({ projectId, item, rule, onClose, onSuccess }: ProgressSubmitModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProgressEntryInput, unknown, ParsedProgressEntryInput>({
    resolver: zodResolver(progressEntryInputSchema),
    defaultValues: {
      workItemId: item.workItemId,
      periodLabel: defaultPeriodLabel(now),
      entryDate: today,
      qtyThisPeriod: "" as unknown as number,
      evidenceUrl: "",
      remarks: "",
      overrunClassification: "none",
    },
  });

  const qtyRaw = Number(useWatch({ control, name: "qtyThisPeriod" }));
  const classification = useWatch({ control, name: "overrunClassification" });
  const overrun = evaluateOverrun({
    contractQty: item.contractQty,
    approvedQty: item.cumulativeApproved,
    pendingQty: item.pendingQty,
    qtyThisPeriod: Number.isFinite(qtyRaw) ? qtyRaw : 0,
    policy: rule.overrunPolicy,
    classification: classification ?? "none",
  });
  const isOverrun = overrun.status !== "ok";
  // Hide a stale "pick a classification" hint once the user has picked one or the overrun is gone.
  const visibleError =
    serverError && serverError.startsWith("Pilih klasifikasi") && overrun.status !== "needs_classification"
      ? null
      : serverError;
  const isBlocked = overrun.status === "blocked";

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isSubmitting) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSubmitting, onClose]);

  async function onSubmit(values: ParsedProgressEntryInput) {
    setServerError(null);
    if (rule.requireEvidenceForProgress && !values.evidenceUrl) {
      setServerError("Tautan evidence wajib diisi sesuai calculation rule proyek ini.");
      return;
    }
    if (overrun.status === "needs_classification") {
      setServerError("Pilih klasifikasi overrun sebelum mengajukan.");
      return;
    }
    if (isBlocked) return;
    const res = await submitProgressAction(projectId, {
      ...values,
      overrunClassification: isOverrun ? values.overrunClassification : "none",
    });
    if (!res.ok) {
      setServerError(res.error);
      return;
    }
    onSuccess(`Progress ${item.itemCode} (${values.qtyThisPeriod} ${item.uom}) diajukan dan menunggu review.`);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-md border border-border bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-white px-6 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Pengajuan Progress
            </p>
            <h2 id="progress-modal-title" className="text-lg font-semibold text-foreground">
              {item.itemCode}
            </h2>
            <p className="text-xs text-muted-foreground">{item.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 px-6 py-5" noValidate>
          <input type="hidden" {...register("workItemId")} />

          <div className="grid grid-cols-3 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs">
            <div>
              <p className="text-muted-foreground">Contract Qty</p>
              <p className="mt-0.5 font-semibold">{item.contractQty} {item.uom}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Approved kumulatif</p>
              <p className="mt-0.5 font-semibold">{item.cumulativeApproved} {item.uom}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Menunggu review</p>
              <p className="mt-0.5 font-semibold">{item.pendingQty} {item.uom}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Label periode *</span>
              <input {...register("periodLabel")} className={inputClass} placeholder="W50-2026" />
              {errors.periodLabel && <p className="text-xs text-red-600">{errors.periodLabel.message}</p>}
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Tanggal entri *</span>
              <input type="date" {...register("entryDate")} className={inputClass} />
              {errors.entryDate && <p className="text-xs text-red-600">{errors.entryDate.message}</p>}
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Qty periode ini ({item.uom}) *</span>
            <input type="number" step="any" min="0" {...register("qtyThisPeriod")} className={inputClass} />
            {errors.qtyThisPeriod && <p className="text-xs text-red-600">{errors.qtyThisPeriod.message}</p>}
          </label>

          {isOverrun && (
            <div
              role="alert"
              className={
                isBlocked
                  ? "space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                  : "space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
              }
            >
              <p className="flex items-start gap-2 font-semibold">
                {isBlocked ? <Ban className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
                {isBlocked ? "Pengajuan diblokir (Block Overrun)" : "Warning Overrun"}
              </p>
              <p className="font-mono text-xs">
                Proyeksi kumulatif {overrun.projectedQty} {item.uom} &gt; Contract Qty {item.contractQty} {item.uom}
                {" "}(lebih {overrun.overrunQty} {item.uom}).
              </p>
              {isBlocked ? (
                <p className="text-xs">
                  Calculation rule proyek tidak mengizinkan kuantitas melebihi Contract Qty. Hubungi Project Control
                  untuk revisi Contract Qty.
                </p>
              ) : (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Klasifikasi overrun *</span>
                  <select {...register("overrunClassification")} className={inputClass}>
                    <option value="none">— Pilih klasifikasi —</option>
                    {overrunClassificationValues
                      .filter((v) => v !== "none")
                      .map((v) => (
                        <option key={v} value={v}>
                          {OVERRUN_CLASSIFICATION_LABELS[v]}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">
              Tautan evidence {rule.requireEvidenceForProgress ? "*" : "(opsional)"}
            </span>
            <input
              type="url"
              {...register("evidenceUrl")}
              className={inputClass}
              placeholder="https://drive.google.com/..."
            />
            <p className="text-[11px] text-muted-foreground">
              Foto / dokumen lapangan (Drive, SharePoint, dll).
              {rule.requireEvidenceForProgress && " Wajib menurut calculation rule proyek."}
            </p>
            {errors.evidenceUrl && <p className="text-xs text-red-600">{errors.evidenceUrl.message}</p>}
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Catatan</span>
            <textarea
              {...register("remarks")}
              rows={3}
              className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            {errors.remarks && <p className="text-xs text-red-600">{errors.remarks.message}</p>}
          </label>

          {visibleError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {visibleError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Batal
            </Button>
            <Button type="submit" disabled={isSubmitting || isBlocked}>
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              Ajukan Progress
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
