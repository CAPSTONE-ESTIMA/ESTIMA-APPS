"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/features/project/schema";
import {
  MANPOWER_TRADE_META,
  type ManpowerItem,
  type ManpowerTimesheetItem,
} from "./schema";
import {
  deleteManpowerTimesheetAction,
  saveManpowerTimesheetAction,
} from "./actions";

interface ManpowerTimesheetPanelProps {
  activeProject: ProjectSummary;
  records: ManpowerItem[];
  timesheets: ManpowerTimesheetItem[];
  canWrite: boolean;
  onFeedback: (fb: { type: "success" | "error"; text: string } | null) => void;
}

function getDaysAgoIso(daysAgo: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return dt.toISOString().slice(0, 10);
}

function getStartOfMonthIso(): string {
  const today = new Date().toISOString().slice(0, 10);
  return `${today.slice(0, 7)}-01`;
}

export function ManpowerTimesheetPanel({
  activeProject,
  records,
  timesheets,
  canWrite,
  onFeedback,
}: ManpowerTimesheetPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const todayIso = new Date().toISOString().slice(0, 10);

  // Form state
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [manpowerId, setManpowerId] = useState<string>(records[0]?.id ?? "");
  const [workDate, setWorkDate] = useState<string>(todayIso);
  const [regularHours, setRegularHours] = useState<string>("8");
  const [overtimeHours, setOvertimeHours] = useState<string>("0");
  const [notes, setNotes] = useState<string>("");

  // Period & Crew filter state
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [crewFilter, setCrewFilter] = useState<string>("all");

  const crews = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) set.add(r.crew);
    for (const t of timesheets) set.add(t.crew);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records, timesheets]);

  const filteredTimesheets = useMemo(() => {
    return timesheets.filter((t) => {
      if (dateFrom && t.workDate < dateFrom) return false;
      if (dateTo && t.workDate > dateTo) return false;
      if (crewFilter !== "all" && t.crew !== crewFilter) return false;
      return true;
    });
  }, [timesheets, dateFrom, dateTo, crewFilter]);

  const periodSummary = useMemo(() => {
    let reg = 0;
    let ot = 0;
    const uniquePeople = new Set<string>();
    for (const t of filteredTimesheets) {
      reg += t.regularHours;
      ot += t.overtimeHours;
      uniquePeople.add(t.manpowerId);
    }
    return {
      regular: Number(reg.toFixed(2)),
      overtime: Number(ot.toFixed(2)),
      total: Number((reg + ot).toFixed(2)),
      entries: filteredTimesheets.length,
      peopleCount: uniquePeople.size,
    };
  }, [filteredTimesheets]);

  const crewRecap = useMemo(() => {
    const map = new Map<
      string,
      { crew: string; regular: number; overtime: number; total: number; people: Set<string>; entries: number }
    >();
    for (const t of filteredTimesheets) {
      const existing = map.get(t.crew) ?? {
        crew: t.crew,
        regular: 0,
        overtime: 0,
        total: 0,
        people: new Set<string>(),
        entries: 0,
      };
      existing.regular += t.regularHours;
      existing.overtime += t.overtimeHours;
      existing.total += t.regularHours + t.overtimeHours;
      existing.people.add(t.manpowerId);
      existing.entries += 1;
      map.set(t.crew, existing);
    }
    return Array.from(map.values())
      .map((row) => ({
        crew: row.crew,
        regular: Number(row.regular.toFixed(2)),
        overtime: Number(row.overtime.toFixed(2)),
        total: Number(row.total.toFixed(2)),
        peopleCount: row.people.size,
        entries: row.entries,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredTimesheets]);

  const parsedReg = Number(regularHours);
  const parsedOt = Number(overtimeHours);
  const liveTotal =
    (Number.isFinite(parsedReg) ? parsedReg : 0) + (Number.isFinite(parsedOt) ? parsedOt : 0);
  const isInvalidHours =
    !Number.isFinite(parsedReg) ||
    !Number.isFinite(parsedOt) ||
    parsedReg < 0 ||
    parsedOt < 0 ||
    liveTotal <= 0 ||
    liveTotal > 24;

  function resetForm() {
    setEditingEntryId(null);
    setManpowerId(records[0]?.id ?? "");
    setWorkDate(todayIso);
    setRegularHours("8");
    setOvertimeHours("0");
    setNotes("");
  }

  function startEdit(entry: ManpowerTimesheetItem) {
    setEditingEntryId(entry.id);
    setManpowerId(entry.manpowerId);
    setWorkDate(entry.workDate);
    setRegularHours(String(entry.regularHours));
    setOvertimeHours(String(entry.overtimeHours));
    setNotes(entry.notes ?? "");
    onFeedback(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetPersonId = manpowerId || records[0]?.id || "";
    if (!targetPersonId) {
      onFeedback({
        type: "error",
        text: "Tambahkan minimal 1 personel terlebih dahulu di tab Register Personel.",
      });
      return;
    }

    onFeedback(null);
    startTransition(async () => {
      const res = await saveManpowerTimesheetAction(activeProject.id, {
        manpowerId: targetPersonId,
        workDate,
        regularHours: Number(regularHours),
        overtimeHours: Number(overtimeHours),
        notes,
      });

      if (!res.ok) {
        onFeedback({ type: "error", text: res.error });
        return;
      }

      onFeedback({
        type: "success",
        text:
          res.data?.mode === "updated"
            ? `Timesheet tanggal ${workDate} berhasil diperbarui & total manhour personel disinkronkan.`
            : `Timesheet tanggal ${workDate} (${liveTotal} jam) berhasil dicatat & disinkronkan ke total manhour.`,
      });
      resetForm();
      router.refresh();
    });
  }

  function handleDelete(entry: ManpowerTimesheetItem) {
    if (
      !window.confirm(
        `Hapus timesheet ${entry.fullName} tanggal ${entry.workDate} (${entry.regularHours + entry.overtimeHours} jam)?`
      )
    ) {
      return;
    }
    onFeedback(null);
    startTransition(async () => {
      const res = await deleteManpowerTimesheetAction(activeProject.id, entry.id);
      if (!res.ok) {
        onFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingEntryId === entry.id) resetForm();
      onFeedback({
        type: "success",
        text: `Timesheet ${entry.fullName} (${entry.workDate}) dihapus & total manhour diperbarui.`,
      });
      router.refresh();
    });
  }

  return (
    <div className={cn("grid gap-6", canWrite ? "xl:grid-cols-[360px_1fr]" : "grid-cols-1")}>
      {/* Daily Timesheet Input Form */}
      {canWrite && (
        <section className="h-fit rounded-md border border-border bg-white p-5">
          <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                {editingEntryId ? "Edit Timesheet Harian" : "Input Manhour Harian"}
              </h2>
            </div>
            {editingEntryId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-foreground"
              >
                <X className="size-3.5" />
                Batal
              </button>
            )}
          </div>

          {records.length === 0 ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Belum ada personel terdaftar. Tambahkan personel di tab{" "}
              <strong>Register Personel</strong> terlebih dahulu sebelum mencatat manhour harian.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="ts-person"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Personel *
                </label>
                <select
                  id="ts-person"
                  required
                  disabled={isPending}
                  value={manpowerId || records[0]?.id || ""}
                  onChange={(e) => setManpowerId(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {records.map((r) => (
                    <option key={r.id} value={r.id}>
                      [{r.employeeCode}] {r.fullName} — {r.crew}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ts-date"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Tanggal Kerja *
                </label>
                <input
                  id="ts-date"
                  type="date"
                  required
                  disabled={isPending}
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ts-reg"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Jam Regular *
                  </label>
                  <input
                    id="ts-reg"
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    required
                    disabled={isPending}
                    value={regularHours}
                    onChange={(e) => setRegularHours(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ts-ot"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Jam Overtime *
                  </label>
                  <input
                    id="ts-ot"
                    type="number"
                    step="0.5"
                    min="0"
                    max="24"
                    required
                    disabled={isPending}
                    value={overtimeHours}
                    onChange={(e) => setOvertimeHours(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Live 24h validation meter */}
              <div
                className={cn(
                  "flex items-center justify-between rounded-md border px-3 py-2 text-xs",
                  isInvalidHours
                    ? "border-red-200 bg-red-50 text-red-800"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                )}
              >
                <span>Total Harian (Maks. 24 jam)</span>
                <strong className="font-mono">
                  {Number.isFinite(liveTotal) ? liveTotal.toFixed(1) : "0.0"} / 24 jam
                </strong>
              </div>

              <div>
                <label
                  htmlFor="ts-notes"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Catatan Aktivitas (Opsional)
                </label>
                <input
                  id="ts-notes"
                  type="text"
                  maxLength={300}
                  disabled={isPending}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Erection scaffold Area 42 / lembur pemasangan cladding"
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <Button type="submit" disabled={isPending || isInvalidHours} className="w-full">
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingEntryId ? (
                  <Save className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingEntryId ? "Simpan Perubahan Timesheet" : "Simpan Manhour Harian"}
              </Button>
              <p className="text-[11px] text-muted-foreground">
                Jika personel &amp; tanggal sama sudah tercatat, sistem otomatis memperbarui entri tanggal tersebut agar tidak duplikat.
              </p>
            </form>
          )}
        </section>
      )}

      {/* Right Column: Period Filter + Crew Recap + Daily Log */}
      <div className="min-w-0 space-y-5">
        {/* Period & Crew Filter Bar */}
        <section className="rounded-md border border-border bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
              <Calendar className="size-3.5 text-primary" />
              Filter Periode &amp; Crew
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                }}
                className={cn(
                  "rounded border px-2 py-1 text-[11px] font-medium",
                  !dateFrom && !dateTo
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-white text-slate-600 hover:bg-slate-50"
                )}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFrom(getDaysAgoIso(6));
                  setDateTo(todayIso);
                }}
                className="rounded border border-border bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                7 Hari Terakhir
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFrom(getStartOfMonthIso());
                  setDateTo(todayIso);
                }}
                className="rounded border border-border bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                Bulan Ini
              </button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <div>
              <label htmlFor="ts-from" className="mb-1 block text-[11px] font-medium text-slate-500">
                Dari Tanggal
              </label>
              <input
                id="ts-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ts-to" className="mb-1 block text-[11px] font-medium text-slate-500">
                Sampai Tanggal
              </label>
              <input
                id="ts-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ts-crew" className="mb-1 block text-[11px] font-medium text-slate-500">
                Filter Crew
              </label>
              <select
                id="ts-crew"
                value={crewFilter}
                onChange={(e) => setCrewFilter(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="all">Semua Crew ({crews.length})</option>
                {crews.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Period Summary Strip */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-blue-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
              Total Manhour Periode
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold text-blue-700">
              {periodSummary.total.toLocaleString("id-ID")} hrs
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {periodSummary.entries} entri · {periodSummary.peopleCount} personel
            </p>
          </div>
          <div className="rounded-md border border-border bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Regular Hours
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold text-foreground">
              {periodSummary.regular.toLocaleString("id-ID")} hrs
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Jam kerja normal</p>
          </div>
          <div className="rounded-md border border-amber-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
              Overtime Hours
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold text-amber-700">
              {periodSummary.overtime.toLocaleString("id-ID")} hrs
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">Jam lembur lapangan</p>
          </div>
        </div>

        {/* Crew Recap Table */}
        <section className="overflow-hidden rounded-md border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-primary" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Rekap Manhour per Crew ({crewRecap.length})
              </h3>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">
              {dateFrom || dateTo ? `${dateFrom || "Awal"} → ${dateTo || "Sekarang"}` : "Semua Periode"}
            </span>
          </div>

          {crewRecap.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">
              Belum ada data timesheet pada periode ini untuk direkap per crew.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-slate-50/70 font-semibold uppercase text-slate-600">
                    <th className="px-4 py-2.5">Crew / Tim</th>
                    <th className="px-4 py-2.5 text-center">Personel</th>
                    <th className="px-4 py-2.5 text-right">Regular</th>
                    <th className="px-4 py-2.5 text-right">Overtime</th>
                    <th className="px-4 py-2.5 text-right">Total Manhour</th>
                    <th className="px-4 py-2.5 text-right">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {crewRecap.map((row) => {
                    const share =
                      periodSummary.total > 0 ? (row.total / periodSummary.total) * 100 : 0;
                    return (
                      <tr key={row.crew} className="hover:bg-slate-50/80">
                        <td className="px-4 py-2.5 font-medium text-foreground">{row.crew}</td>
                        <td className="px-4 py-2.5 text-center font-mono text-slate-600">
                          {row.peopleCount} org ({row.entries} log)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                          {row.regular} hrs
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-amber-700">
                          {row.overtime} hrs
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-foreground">
                          {row.total} hrs
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                          {share.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Daily Timesheet Log Table */}
        <section className="overflow-hidden rounded-md border border-border bg-white">
          <div className="border-b border-border bg-slate-50 px-4 py-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Log Timesheet Harian ({filteredTimesheets.length})
            </h3>
          </div>

          {filteredTimesheets.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              Belum ada catatan jam kerja harian yang cocok dengan filter periode/crew.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-slate-50/70 text-xs font-semibold uppercase text-slate-600">
                    <th className="px-4 py-2.5">Tanggal</th>
                    <th className="px-4 py-2.5">Personel</th>
                    <th className="px-4 py-2.5">Crew &amp; Trade</th>
                    <th className="px-4 py-2.5 text-right">Reg / OT</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                    {canWrite && <th className="px-4 py-2.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredTimesheets.map((entry) => {
                    const tradeMeta = MANPOWER_TRADE_META[entry.trade];
                    const total = Number((entry.regularHours + entry.overtimeHours).toFixed(2));
                    return (
                      <tr
                        key={entry.id}
                        className={cn(
                          "hover:bg-slate-50/80",
                          editingEntryId === entry.id && "bg-blue-50/60"
                        )}
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                          {entry.workDate}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-sm font-medium text-foreground">{entry.fullName}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {entry.employeeCode}
                            {entry.notes ? ` · ${entry.notes}` : ""}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs">
                          <p className="font-medium text-slate-700">{entry.crew}</p>
                          <span
                            className={cn(
                              "mt-0.5 inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium",
                              tradeMeta.badgeClass
                            )}
                          >
                            {tradeMeta.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs text-slate-600">
                          R: {entry.regularHours} · OT: {entry.overtimeHours}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold text-foreground">
                          {total} hrs
                        </td>
                        {canWrite && (
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => startEdit(entry)}
                                aria-label={`Edit timesheet ${entry.fullName} ${entry.workDate}`}
                                className="h-8 px-2"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => handleDelete(entry)}
                                aria-label={`Hapus timesheet ${entry.fullName} ${entry.workDate}`}
                                className="h-8 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
