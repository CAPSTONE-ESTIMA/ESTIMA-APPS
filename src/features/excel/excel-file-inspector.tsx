"use client";

import { useRef, useState } from "react";
import { FileSearch, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inspectSpreadsheetFile, type InspectedWorkbook } from "@/lib/excel-staging";
import { cn } from "@/lib/utils";

interface ExcelFileInspectorProps {
  inspected: InspectedWorkbook | null;
  sheetName: string;
  headerRow: number;
  dataStartRow: number;
  disabled: boolean;
  onInspected: (workbook: InspectedWorkbook | null) => void;
  onPickSheet: (name: string) => void;
  onPickHeaderRow: (row: number) => void;
}

const PREVIEW_ROWS = 20;
const PREVIEW_COLUMNS = 26;

/** Membaca file contoh dari client supaya sheet, baris header, dan kolom tinggal dipilih. */
export function ExcelFileInspector({
  inspected,
  sheetName,
  headerRow,
  dataStartRow,
  disabled,
  onInspected,
  onPickSheet,
  onPickHeaderRow,
}: ExcelFileInspectorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sheet = inspected?.sheets.find((s) => s.name === sheetName) ?? null;
  const previewRows = sheet?.rows.slice(0, PREVIEW_ROWS) ?? [];
  const columnCount = Math.min(PREVIEW_COLUMNS, Math.max(0, ...previewRows.map((row) => row.length)));

  async function readFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setIsReading(true);
    try {
      const workbook = await inspectSpreadsheetFile(file);
      onInspected(workbook);
      if (!workbook.sheets.some((s) => s.name === sheetName) && !sheetName.includes("*")) {
        onPickSheet(workbook.sheets[0]?.name ?? "");
      }
    } catch (err) {
      onInspected(null);
      setError(err instanceof Error ? err.message : "Gagal membaca file contoh.");
    } finally {
      setIsReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2.5 rounded-md border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-700">
          <span className="block font-semibold">Mulai dari file contoh client</span>
          <span className="text-[11px] text-muted-foreground">
            {inspected ? inspected.fileName : "Dibaca di browser saja, tidak disimpan."}
          </span>
        </p>
        <Button type="button" size="sm" variant="outline" disabled={disabled || isReading} onClick={() => inputRef.current?.click()}>
          {isReading ? <Loader2 className="size-3.5 animate-spin" /> : <FileSearch className="size-3.5" />}
          Baca File
        </Button>
        <input
          ref={inputRef}
          id="excel-inspect-file-input"
          type="file"
          accept=".xlsx,.xls,.csv"
          className="sr-only"
          onChange={(e) => readFile(e.target.files?.[0])}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}

      {inspected && (
        <>
          <select
            aria-label="Sheet pada file contoh"
            value={sheet?.name ?? ""}
            onChange={(e) => onPickSheet(e.target.value)}
            className="h-8 w-full rounded border border-slate-300 bg-white px-2 font-mono text-xs focus:border-blue-600 focus:outline-none"
          >
            {!sheet && <option value="">Pilih sheet untuk melihat isinya</option>}
            {inspected.sheets.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
          {sheet && (
            <>
              <p className="text-[11px] text-muted-foreground">
                Klik nomor baris yang berisi judul kolom. Biru = header, hijau = baris data pertama.
              </p>
              <div className="max-h-64 overflow-auto rounded border border-slate-200 bg-white">
                <table className="border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-slate-100 font-mono text-slate-600">
                    <tr>
                      <th className="px-1.5 py-1" />
                      {Array.from({ length: columnCount }, (_, c) => (
                        <th key={c} className="border-l border-slate-200 px-1.5 py-1 font-semibold">
                          {String.fromCharCode(65 + c)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, r) => (
                      <tr
                        key={r}
                        className={cn(
                          "border-t border-slate-100",
                          r + 1 === headerRow && "bg-blue-50 font-semibold",
                          r + 1 === dataStartRow && "bg-emerald-50"
                        )}
                      >
                        <th className="p-0">
                          <button
                            type="button"
                            aria-label={`Jadikan baris ${r + 1} sebagai header`}
                            onClick={() => onPickHeaderRow(r + 1)}
                            className="w-full px-1.5 py-1 font-mono font-medium text-slate-500 hover:bg-blue-100"
                          >
                            {r + 1}
                          </button>
                        </th>
                        {Array.from({ length: columnCount }, (_, c) => (
                          <td key={c} className="max-w-28 truncate border-l border-slate-100 px-1.5 py-1" title={row[c]}>
                            {row[c]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
