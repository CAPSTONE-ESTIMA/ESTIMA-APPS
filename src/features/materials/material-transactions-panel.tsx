"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, ClipboardList, PackageCheck, Plus, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectRole } from "@/features/administration/schema";
import type { WorkItemOption } from "@/features/wbs/schema";
import { canPostMaterialMovement, canRequestMaterial, isOpenRequest } from "@/lib/material-rules";
import {
  MATERIAL_TX_STATUS_META,
  MATERIAL_TX_TYPE_META,
  type MaterialItem,
  type MaterialTransactionItem,
} from "./schema";
import { cancelMaterialRequestAction } from "./actions";
import { MaterialTransactionModal, type MaterialTransactionMode } from "./material-transaction-modal";

interface MaterialTransactionsPanelProps {
  projectId: string;
  role: ProjectRole;
  currentUserId: string;
  materials: MaterialItem[];
  workItems: WorkItemOption[];
  transactions: MaterialTransactionItem[];
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

type TxFilter = "open_requests" | "all" | "request" | "issue" | "return";

const FILTERS: { value: TxFilter; label: string }[] = [
  { value: "open_requests", label: "Permintaan Terbuka" },
  { value: "all", label: "Semua" },
  { value: "request", label: "Request" },
  { value: "issue", label: "Issue" },
  { value: "return", label: "Return" },
];

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

/** Panel "Permintaan & Mutasi Gudang" pada /materials (PRD 4.8). */
export function MaterialTransactionsPanel({
  projectId,
  role,
  currentUserId,
  materials,
  workItems,
  transactions,
  onFeedback,
}: MaterialTransactionsPanelProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<TxFilter>("open_requests");
  const [modal, setModal] = useState<{ mode: MaterialTransactionMode; fromRequest?: MaterialTransactionItem } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const canRequest = canRequestMaterial(role).ok;
  const canMove = canPostMaterialMovement(role).ok;
  const openRequests = transactions.filter(isOpenRequest).length;

  const filtered = useMemo(() => {
    if (filter === "all") return transactions;
    if (filter === "open_requests") return transactions.filter(isOpenRequest);
    return transactions.filter((t) => t.type === filter);
  }, [transactions, filter]);

  function canCancel(tx: MaterialTransactionItem) {
    if (!isOpenRequest(tx)) return false;
    return tx.createdBy === currentUserId || role === "warehouse" || role === "manager";
  }

  function handleCancel(tx: MaterialTransactionItem) {
    const reason = window.prompt(`Batalkan permintaan ${tx.materialCode} (${tx.qty} ${tx.unit})? Alasan (opsional):`);
    if (reason === null) return;
    startTransition(async () => {
      const res = await cancelMaterialRequestAction(projectId, tx.id, reason);
      if (!res.ok) {
        onFeedback({ type: "error", text: res.error });
        return;
      }
      onFeedback({ type: "success", text: `Permintaan ${tx.materialCode} dibatalkan.` });
      router.refresh();
    });
  }

  return (
    <section className="rounded-md border border-border bg-white" aria-labelledby="material-tx-heading">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 id="material-tx-heading" className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ArrowRightLeft className="size-4 text-blue-700" />
            Permintaan &amp; Mutasi Gudang
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Request dari lapangan (tertaut Work Item) untuk ditindaklanjuti Warehouse, serta riwayat mutasi stok.
            {openRequests > 0 && (
              <span className="ml-1 font-semibold text-amber-700">{openRequests} permintaan menunggu.</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canRequest && (
            <Button size="sm" onClick={() => setModal({ mode: "request" })} disabled={materials.length === 0}>
              <Plus className="size-3.5" />
              Ajukan Permintaan
            </Button>
          )}
          {canMove && (
            <>
              <Button size="sm" variant="outline" onClick={() => setModal({ mode: "issue" })} disabled={materials.length === 0}>
                <ArrowUpFromLine className="size-3.5" />
                Issue
              </Button>
              <Button size="sm" variant="outline" onClick={() => setModal({ mode: "return" })} disabled={materials.length === 0}>
                <ArrowDownToLine className="size-3.5" />
                Return
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border px-5 py-3">
        {FILTERS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setFilter(opt.value)}
            className={cn(
              "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
              filter === opt.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            {opt.label}
            {opt.value === "open_requests" && openRequests > 0 ? ` (${openRequests})` : ""}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <ClipboardList className="mx-auto size-6 text-slate-400" />
          <p className="mt-2 text-sm text-muted-foreground">
            {filter === "open_requests" ? "Tidak ada permintaan material yang menunggu." : "Belum ada transaksi."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Work Item</th>
                <th className="px-4 py-3">Oleh</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((tx) => {
                const typeMeta = MATERIAL_TX_TYPE_META[tx.type];
                const statusMeta = MATERIAL_TX_STATUS_META[tx.status];
                return (
                  <tr key={tx.id} className="align-top hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={cn("inline-flex rounded border px-2 py-0.5 text-xs font-medium", typeMeta.badgeClass)}>
                        {typeMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-slate-900">{tx.materialCode}</p>
                      <p className="text-xs text-muted-foreground">{tx.materialName}</p>
                      {tx.notes && <p className="mt-1 whitespace-pre-line text-[11px] text-slate-500">{tx.notes}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold">
                      {tx.type === "issue" ? "−" : tx.type === "return" ? "+" : ""}
                      {tx.qty.toLocaleString("id-ID")} {tx.unit}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {tx.workItemCode ? (
                        <>
                          <p className="font-mono font-semibold text-slate-800">{tx.workItemCode}</p>
                          <p className="text-muted-foreground">{tx.workItemDescription}</p>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">{tx.createdByName ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={cn("inline-flex rounded border px-2 py-0.5 text-xs font-medium", statusMeta.badgeClass)}>
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canMove && isOpenRequest(tx) && (
                          <Button
                            size="sm"
                            disabled={isPending}
                            onClick={() => setModal({ mode: "issue", fromRequest: tx })}
                            aria-label={`Issue untuk permintaan ${tx.materialCode}`}
                          >
                            <PackageCheck className="size-3.5" />
                            Issue
                          </Button>
                        )}
                        {canCancel(tx) && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handleCancel(tx)}
                            aria-label={`Batalkan permintaan ${tx.materialCode}`}
                          >
                            <XCircle className="size-3.5 text-red-600" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <MaterialTransactionModal
          key={`${modal.mode}-${modal.fromRequest?.id ?? "new"}`}
          projectId={projectId}
          mode={modal.mode}
          fromRequest={modal.fromRequest}
          materials={materials}
          workItems={workItems}
          onClose={() => setModal(null)}
          onSuccess={(text) => {
            onFeedback({ type: "success", text });
            setFilter(modal.mode === "request" ? "open_requests" : "all");
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
