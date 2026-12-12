"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { countReportPeriods, parseIsoDate, type ReportPeriodType } from "@/lib/insulation-report";

interface InsulationExportButtonProps {
  projectId: string;
  startDate: string | null;
  canExport: boolean;
  /** "inline" = compact toolbar (Insulation page), "card" = Export Center card (Reports page). */
  variant?: "inline" | "card";
}

function filenameFrom(header: string | null, fallback: string) {
  const star = header?.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) return decodeURIComponent(star[1]);
  const plain = header?.match(/filename="([^"]+)"/i);
  return plain?.[1] ?? fallback;
}

/**
 * Download the client "Quantity Progress Sheet Insulation" workbook (.xlsx) for week n or
 * month n (SCRUM-86). Only Project Control, Project Manager and Admin see the control.
 */
export function InsulationExportButton({ projectId, startDate, canExport, variant = "inline" }: InsulationExportButtonProps) {
  const start = useMemo(() => parseIsoDate(startDate), [startDate]);
  const [type, setType] = useState<ReportPeriodType>("week");
  const current = useMemo(() => (start ? countReportPeriods(start, new Date(), type) : 1), [start, type]);
  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canExport) return null;
  const n = index ?? current;

  async function handleExport() {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ projectId, period: type, n: String(n) });
      const res = await fetch(`/api/reports/insulation-progress?${params.toString()}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Gagal membuat file Excel.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filenameFrom(
        res.headers.get("Content-Disposition"),
        `${type === "week" ? "W" : "M"}-${n} Progress insulation.xlsx`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Gagal mengunduh file Excel. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={`ins-export-type-${variant}`} className="sr-only">
        Jenis periode
      </label>
      <select
        id={`ins-export-type-${variant}`}
        value={type}
        onChange={(e) => {
          setType(e.target.value as ReportPeriodType);
          setIndex(null);
        }}
        className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
      >
        <option value="week">Mingguan (W-n)</option>
        <option value="month">Bulanan (M-n)</option>
      </select>
      <label htmlFor={`ins-export-n-${variant}`} className="sr-only">
        Nomor periode
      </label>
      <div className="flex items-center rounded-md border border-slate-300 bg-white pl-2 text-sm">
        <span className="font-mono text-slate-500">{type === "week" ? "W-" : "M-"}</span>
        <input
          id={`ins-export-n-${variant}`}
          type="number"
          min={1}
          max={260}
          value={n}
          onChange={(e) => setIndex(Math.max(1, Math.min(260, Number(e.target.value) || 1)))}
          className="w-14 rounded-md bg-transparent px-1 py-1.5 font-mono focus:outline-none"
        />
      </div>
      <Button
        size="sm"
        variant={variant === "card" ? "default" : "outline"}
        onClick={handleExport}
        disabled={busy || !start}
        data-testid="insulation-export-xlsx"
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <FileSpreadsheet className="size-3.5" />}
        Export Excel (.xlsx)
      </Button>
    </div>
  );

  const hint = !start ? (
    <p className="text-xs text-amber-700">Isi Start Date proyek dulu agar periode W-n / M-n bisa dihitung.</p>
  ) : error ? (
    <p className="text-xs text-red-600" role="alert">
      {error}
    </p>
  ) : null;

  if (variant === "card") {
    return (
      <section className="rounded-md border border-emerald-200 bg-emerald-50/40 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 shrink-0 text-emerald-700" />
              <h3 className="font-semibold text-foreground">Quantity Progress Sheet Insulation (format client)</h3>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              File .xlsx dengan sheet spect, W-n, M-n, WP-n dan MP-n persis template client: formula hidup (Total, M², WF %,
              kumulatif), subtotal per kategori, cek OK / CHECK !!, dan blok tanda tangan. Hanya progress yang sudah Approved.
            </p>
          </div>
          <div className="shrink-0">{controls}</div>
        </div>
        {hint && <div className="mt-2">{hint}</div>}
      </section>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {controls}
      {hint}
    </div>
  );
}
