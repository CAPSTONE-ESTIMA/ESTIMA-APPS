"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorkItemOption } from "@/features/wbs/schema";
import type { MaterialItem } from "./schema";
import { requestMaterialAction } from "./actions";

interface MaterialTransactionModalProps {
  projectId: string;
  materials: MaterialItem[];
  workItems: WorkItemOption[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700";

/** Form pengajuan permintaan material oleh Supervisor (SCRUM-67). */
export function MaterialTransactionModal({
  projectId,
  materials,
  workItems,
  onClose,
  onSuccess,
}: MaterialTransactionModalProps) {
  const [materialId, setMaterialId] = useState("");
  const [workItemId, setWorkItemId] = useState("");
  const [qty, setQty] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMaterial = useMemo(() => materials.find((m) => m.id === materialId) ?? null, [materials, materialId]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const qtyNumber = Number(qty);
    if (!materialId) return setError("Pilih material yang diminta.");
    if (!workItemId) return setError("Pilih Work Item terkait.");
    if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) return setError("Qty harus lebih dari 0.");

    setBusy(true);
    setError(null);
    const res = await requestMaterialAction(projectId, { materialId, workItemId, qty: qtyNumber, notes });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSuccess(
      `Permintaan ${qtyNumber.toLocaleString("id-ID")} ${selectedMaterial?.unit ?? ""} ${selectedMaterial?.materialCode ?? ""} diajukan ke Warehouse.`
    );
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="material-tx-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form onSubmit={submit} className="w-full max-w-lg rounded-md border border-border bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Permintaan &amp; Mutasi Gudang
            </p>
            <h2 id="material-tx-title" className="text-base font-semibold text-foreground">
              Ajukan Permintaan Material
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Tutup"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div>
            <label htmlFor="tx-material" className={labelClass}>
              Material
            </label>
            <select id="tx-material" value={materialId} onChange={(e) => setMaterialId(e.target.value)} className={inputClass}>
              <option value="">— Pilih material —</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.materialCode} — {m.name} ({m.unit})
                </option>
              ))}
            </select>
            {selectedMaterial && (
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                Saldo tersedia saat ini: {selectedMaterial.stockAvailable.toLocaleString("id-ID")} {selectedMaterial.unit}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="tx-work-item" className={labelClass}>
              Work Item terkait
            </label>
            <select id="tx-work-item" value={workItemId} onChange={(e) => setWorkItemId(e.target.value)} className={inputClass}>
              <option value="">— Pilih Work Item —</option>
              {workItems.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.itemCode} — {w.description} ({w.discipline})
                </option>
              ))}
            </select>
            {workItems.length === 0 && (
              <p className="mt-1 text-[11px] text-amber-700">
                Belum ada Work Item di proyek ini. Tambahkan dulu di modul WBS &amp; Work Items.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="tx-qty" className={labelClass}>
              Qty diminta {selectedMaterial ? `(${selectedMaterial.unit})` : ""}
            </label>
            <input
              id="tx-qty"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="tx-notes" className={labelClass}>
              Catatan (opsional)
            </label>
            <textarea
              id="tx-notes"
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. kebutuhan shift malam area Unit 200"
              className={inputClass}
            />
          </div>

          <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            Permintaan hanya dicatat dan diteruskan ke Warehouse — saldo stok tidak berubah sampai Warehouse melakukan Issue.
          </p>

          {error && (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            Ajukan Permintaan
          </Button>
        </div>
      </form>
    </div>
  );
}
