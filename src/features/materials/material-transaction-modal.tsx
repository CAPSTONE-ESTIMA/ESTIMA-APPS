"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorkItemOption } from "@/features/wbs/schema";
import { validateMovement } from "@/lib/material-rules";
import type { MaterialItem, MaterialTransactionItem } from "./schema";
import { postMaterialMovementAction, requestMaterialAction } from "./actions";

export type MaterialTransactionMode = "request" | "issue" | "return";

interface MaterialTransactionModalProps {
  projectId: string;
  mode: MaterialTransactionMode;
  materials: MaterialItem[];
  workItems: WorkItemOption[];
  /** Issue untuk memenuhi permintaan Supervisor (SCRUM-68). */
  fromRequest?: MaterialTransactionItem | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const MODE_META: Record<MaterialTransactionMode, { title: string; submit: string; qtyLabel: string }> = {
  request: { title: "Ajukan Permintaan Material", submit: "Ajukan Permintaan", qtyLabel: "Qty diminta" },
  issue: { title: "Issue Material ke Lapangan", submit: "Catat Issue", qtyLabel: "Qty issue" },
  return: { title: "Return Material ke Gudang", submit: "Catat Return", qtyLabel: "Qty return" },
};

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700";

/**
 * Form transaksi gudang:
 * - request (Supervisor, SCRUM-67): tertaut Work Item, tidak mengubah saldo.
 * - issue / return (Warehouse, SCRUM-68): divalidasi terhadap saldo.
 */
export function MaterialTransactionModal({
  projectId,
  mode,
  materials,
  workItems,
  fromRequest = null,
  onClose,
  onSuccess,
}: MaterialTransactionModalProps) {
  const meta = MODE_META[mode];
  const [materialId, setMaterialId] = useState(fromRequest?.materialId ?? "");
  const [workItemId, setWorkItemId] = useState(fromRequest?.workItemId ?? "");
  const [qty, setQty] = useState(fromRequest ? String(fromRequest.qty) : "");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMaterial = useMemo(() => materials.find((m) => m.id === materialId) ?? null, [materials, materialId]);
  const qtyNumber = Number(qty);
  const balanceGuard =
    mode !== "request" && selectedMaterial && qty !== "" && Number.isFinite(qtyNumber) && qtyNumber > 0
      ? validateMovement(selectedMaterial, mode, qtyNumber, selectedMaterial.unit)
      : null;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!materialId) return setError("Pilih material.");
    if (mode === "request" && !workItemId) return setError("Pilih Work Item terkait.");
    if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) return setError("Qty harus lebih dari 0.");
    if (balanceGuard && !balanceGuard.ok) return setError(balanceGuard.reason);

    setBusy(true);
    setError(null);
    const res =
      mode === "request"
        ? await requestMaterialAction(projectId, { materialId, workItemId, qty: qtyNumber, notes })
        : await postMaterialMovementAction(projectId, {
            type: mode,
            materialId,
            qty: qtyNumber,
            workItemId,
            requestId: fromRequest?.id ?? "",
            notes,
          });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const label = `${qtyNumber.toLocaleString("id-ID")} ${selectedMaterial?.unit ?? ""} ${selectedMaterial?.materialCode ?? ""}`;
    onSuccess(
      mode === "request"
        ? `Permintaan ${label} diajukan ke Warehouse.`
        : mode === "issue"
          ? `Issue ${label} tercatat${fromRequest ? " dan permintaan ditandai terpenuhi" : ""}.`
          : `Return ${label} tercatat ke gudang.`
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
              {meta.title}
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
            <select
              id="tx-material"
              value={materialId}
              disabled={Boolean(fromRequest)}
              onChange={(e) => setMaterialId(e.target.value)}
              className={inputClass}
            >
              <option value="">— Pilih material —</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.materialCode} — {m.name} ({m.unit})
                </option>
              ))}
            </select>
            {selectedMaterial && (
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                Saldo tersedia: {selectedMaterial.stockAvailable.toLocaleString("id-ID")} {selectedMaterial.unit} · Issued aktif:{" "}
                {selectedMaterial.stockIssued.toLocaleString("id-ID")} {selectedMaterial.unit}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="tx-work-item" className={labelClass}>
              Work Item terkait{mode === "request" ? "" : " (opsional)"}
            </label>
            <select
              id="tx-work-item"
              value={workItemId}
              disabled={Boolean(fromRequest)}
              onChange={(e) => setWorkItemId(e.target.value)}
              className={inputClass}
            >
              <option value="">{mode === "request" ? "— Pilih Work Item —" : "— Tidak ditautkan —"}</option>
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
              {meta.qtyLabel} {selectedMaterial ? `(${selectedMaterial.unit})` : ""}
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
            {balanceGuard && !balanceGuard.ok && (
              <p className="mt-1 text-[11px] font-medium text-red-600">{balanceGuard.reason}</p>
            )}
            {fromRequest && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Memenuhi permintaan {fromRequest.createdByName ?? "Supervisor"}: {fromRequest.qty.toLocaleString("id-ID")}{" "}
                {fromRequest.unit}.
              </p>
            )}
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
            {mode === "request"
              ? "Permintaan hanya dicatat dan diteruskan ke Warehouse — saldo stok tidak berubah sampai Warehouse melakukan Issue."
              : mode === "issue"
                ? "Issue mengurangi saldo tersedia dan menambah qty issued. Ditolak jika melebihi saldo tersedia."
                : "Return menambah saldo tersedia dan mengurangi qty issued. Ditolak jika melebihi qty issued aktif."}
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
          <Button type="submit" size="sm" disabled={busy || Boolean(balanceGuard && !balanceGuard.ok)}>
            {busy && <Loader2 className="size-3.5 animate-spin" />}
            {meta.submit}
          </Button>
        </div>
      </form>
    </div>
  );
}
