"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/features/project/schema";
import {
  WBS_DISCIPLINE_LABELS,
  WORK_ITEM_STATUS_META,
  wbsDisciplineValues,
  workItemStatusValues,
  workItemUomValues,
  type WbsDiscipline,
  type WbsNodeRecord,
  type WorkItemRecord,
  type WorkItemStatus,
  type LinkedFieldRecord,
} from "./schema";
import {
  createWorkItemAction,
  deleteWorkItemAction,
  updateWorkItemAction,
} from "./actions";
import { LinkedFieldList } from "./linked-field-list";

interface WorkItemsPanelProps {
  activeProject: ProjectSummary;
  nodes: WbsNodeRecord[];
  workItems: WorkItemRecord[];
  fieldLinks: LinkedFieldRecord[];
  canWrite: boolean;
  onFeedback: (fb: { type: "success" | "error"; text: string } | null) => void;
}

export function WorkItemsPanel({
  activeProject,
  nodes,
  workItems,
  fieldLinks,
  canWrite,
  onFeedback,
}: WorkItemsPanelProps) {
  const router = useRouter();
  const linksByItem = useMemo(() => {
    const map = new Map<string, LinkedFieldRecord[]>();
    for (const link of fieldLinks) {
      const bucket = map.get(link.workItemId) ?? [];
      bucket.push(link);
      map.set(link.workItemId, bucket);
    }
    return map;
  }, [fieldLinks]);
  const [isPending, startTransition] = useTransition();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [wbsNodeId, setWbsNodeId] = useState<string>(nodes[0]?.id ?? "");
  const [itemCode, setItemCode] = useState("");
  const [equipmentOrTag, setEquipmentOrTag] = useState("");
  const [description, setDescription] = useState("");
  const [discipline, setDiscipline] = useState<WbsDiscipline>("scaffolding");
  const [uom, setUom] = useState<string>("m2");
  const [contractQty, setContractQty] = useState("");
  const [weightFactor, setWeightFactor] = useState("1");
  const [plannedQtyToDate, setPlannedQtyToDate] = useState("0");
  const [status, setStatus] = useState<WorkItemStatus>("active");

  const [search, setSearch] = useState("");
  const [wbsFilter, setWbsFilter] = useState<string>("all");

  const totalWeight = useMemo(
    () => workItems.reduce((sum, item) => sum + item.weightFactor, 0),
    [workItems]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workItems.filter((item) => {
      if (wbsFilter !== "all" && item.wbsNodeId !== wbsFilter) return false;
      if (!q) return true;
      return (
        item.itemCode.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.equipmentOrTag ?? "").toLowerCase().includes(q) ||
        item.wbsCode.toLowerCase().includes(q)
      );
    });
  }, [workItems, search, wbsFilter]);

  function resetForm() {
    setEditingId(null);
    setWbsNodeId(nodes[0]?.id ?? "");
    setItemCode("");
    setEquipmentOrTag("");
    setDescription("");
    setDiscipline("scaffolding");
    setUom("m2");
    setContractQty("");
    setWeightFactor("1");
    setPlannedQtyToDate("0");
    setStatus("active");
  }

  function startEdit(item: WorkItemRecord) {
    setEditingId(item.id);
    setWbsNodeId(item.wbsNodeId);
    setItemCode(item.itemCode);
    setEquipmentOrTag(item.equipmentOrTag ?? "");
    setDescription(item.description);
    setDiscipline(item.discipline);
    setUom(item.uom);
    setContractQty(String(item.contractQty));
    setWeightFactor(String(item.weightFactor));
    setPlannedQtyToDate(String(item.plannedQtyToDate));
    setStatus(item.status);
    onFeedback(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetWbsId = wbsNodeId || nodes[0]?.id || "";
    if (!targetWbsId) {
      onFeedback({
        type: "error",
        text: "Buat minimal 1 node WBS terlebih dahulu di tab Struktur WBS.",
      });
      return;
    }

    onFeedback(null);
    const payload = {
      wbsNodeId: targetWbsId,
      itemCode,
      equipmentOrTag,
      description,
      discipline,
      uom,
      contractQty: Number(contractQty),
      weightFactor: Number(weightFactor),
      plannedQtyToDate: Number(plannedQtyToDate) || 0,
      status,
    };

    startTransition(async () => {
      const res = editingId
        ? await updateWorkItemAction(activeProject.id, editingId, payload)
        : await createWorkItemAction(activeProject.id, payload);

      if (!res.ok) {
        onFeedback({ type: "error", text: res.error });
        return;
      }

      onFeedback({
        type: "success",
        text: editingId
          ? `Work Item [${itemCode.trim().toUpperCase()}] berhasil diperbarui.`
          : `Work Item [${itemCode.trim().toUpperCase()}] berhasil ditambahkan dan ditautkan ke WBS.`,
      });
      resetForm();
      router.refresh();
    });
  }

  function handleDelete(item: WorkItemRecord) {
    if (!window.confirm(`Hapus Work Item [${item.itemCode}] ${item.description}?`)) return;
    onFeedback(null);
    startTransition(async () => {
      const res = await deleteWorkItemAction(activeProject.id, item.id);
      if (!res.ok) {
        onFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingId === item.id) resetForm();
      onFeedback({
        type: "success",
        text: `Work Item [${item.itemCode}] berhasil dihapus dan dicatat di audit trail.`,
      });
      router.refresh();
    });
  }

  return (
    <div className={cn("grid gap-6", canWrite ? "xl:grid-cols-[380px_1fr]" : "grid-cols-1")}>
      {/* Create / Edit Work Item Form */}
      {canWrite && (
        <section className="h-fit rounded-md border border-border bg-white p-5">
          <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="size-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                {editingId ? "Edit Work Item" : "Tambah Work Item Kontrak"}
              </h2>
            </div>
            {editingId && (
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

          {nodes.length === 0 ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Belum ada node WBS pada proyek ini. Silakan buat minimal 1 node WBS terlebih dahulu di
              tab <strong>Struktur WBS</strong> sebelum menambahkan Work Item.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="wi-wbs"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Node WBS Induk *
                </label>
                <select
                  id="wi-wbs"
                  required
                  disabled={isPending}
                  value={wbsNodeId || nodes[0]?.id || ""}
                  onChange={(e) => setWbsNodeId(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      [{n.code}] {n.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="wi-code"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Item Code *
                  </label>
                  <input
                    id="wi-code"
                    type="text"
                    required
                    disabled={isPending}
                    value={itemCode}
                    onChange={(e) => setItemCode(e.target.value)}
                    placeholder="WI-SCF-001"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm uppercase text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wi-tag"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Equipment / Tag
                  </label>
                  <input
                    id="wi-tag"
                    type="text"
                    disabled={isPending}
                    value={equipmentOrTag}
                    onChange={(e) => setEquipmentOrTag(e.target.value)}
                    placeholder="V-101 / Line 4in"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="wi-desc"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Deskripsi Pekerjaan *
                </label>
                <input
                  id="wi-desc"
                  type="text"
                  required
                  disabled={isPending}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Erection tubular scaffolding area reactor V-101"
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="wi-discipline"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Disiplin *
                  </label>
                  <select
                    id="wi-discipline"
                    disabled={isPending}
                    value={discipline}
                    onChange={(e) => setDiscipline(e.target.value as WbsDiscipline)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    {wbsDisciplineValues.map((d) => (
                      <option key={d} value={d}>
                        {WBS_DISCIPLINE_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="wi-uom"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    UOM (Satuan) *
                  </label>
                  <select
                    id="wi-uom"
                    disabled={isPending}
                    value={uom}
                    onChange={(e) => setUom(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-xs font-medium text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    {workItemUomValues.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="wi-contract"
                    className="mb-1 block text-[11px] font-semibold uppercase text-slate-700"
                  >
                    Contract Qty *
                  </label>
                  <input
                    id="wi-contract"
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    disabled={isPending}
                    value={contractQty}
                    onChange={(e) => setContractQty(e.target.value)}
                    placeholder="120"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wi-wf"
                    className="mb-1 block text-[11px] font-semibold uppercase text-slate-700"
                  >
                    Weight Factor *
                  </label>
                  <input
                    id="wi-wf"
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    disabled={isPending}
                    value={weightFactor}
                    onChange={(e) => setWeightFactor(e.target.value)}
                    placeholder="1.0"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wi-planned"
                    className="mb-1 block text-[11px] font-semibold uppercase text-slate-700"
                  >
                    Planned Qty
                  </label>
                  <input
                    id="wi-planned"
                    type="number"
                    step="any"
                    min="0"
                    disabled={isPending}
                    value={plannedQtyToDate}
                    onChange={(e) => setPlannedQtyToDate(e.target.value)}
                    placeholder="0"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="wi-status"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Status Item
                </label>
                <select
                  id="wi-status"
                  disabled={isPending}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as WorkItemStatus)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  {workItemStatusValues.map((s) => (
                    <option key={s} value={s}>
                      {WORK_ITEM_STATUS_META[s].label}
                    </option>
                  ))}
                </select>
              </div>

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingId ? (
                  <Save className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingId ? "Simpan Perubahan Work Item" : "Tambah Work Item"}
              </Button>
            </form>
          )}
        </section>
      )}

      {/* Work Items Table */}
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white p-4">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari item code, tag, deskripsi, atau WBS..."
              className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter berdasarkan node WBS"
              value={wbsFilter}
              onChange={(e) => setWbsFilter(e.target.value)}
              className="h-9 rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              <option value="all">Semua Node WBS ({workItems.length})</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  [{n.code}] {n.name}
                </option>
              ))}
            </select>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-600">
              Total WF: <strong className="text-foreground">{totalWeight.toFixed(2)}</strong>
            </span>
          </div>
        </div>

        {workItems.length === 0 ? (
          <div className="rounded-md border border-border bg-white p-10 text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-500">
              <ClipboardList className="size-6" />
            </div>
            <h2 className="text-base font-semibold text-foreground">
              Belum ada Work Item kontrak pada proyek ini
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
              {canWrite
                ? "Tambahkan Work Item lengkap dengan Contract Qty, UOM, dan Weight Factor yang tertaut ke node WBS."
                : "Project Control atau Project Manager belum menambahkan Work Item kontrak untuk proyek ini."}
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-md border border-border bg-white p-8 text-center text-sm text-muted-foreground">
            Tidak ada Work Item yang cocok dengan filter pencarian.
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="px-4 py-3">Item Code &amp; Deskripsi</th>
                    <th className="px-4 py-3">Node WBS</th>
                    <th className="px-4 py-3 text-right">Contract Qty</th>
                    <th className="px-4 py-3 text-right">Planned to Date</th>
                    <th className="px-4 py-3 text-right">Weight</th>
                    <th className="px-4 py-3">Status</th>
                    {canWrite && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredItems.map((item) => {
                    const statusMeta = WORK_ITEM_STATUS_META[item.status];
                    const plannedPct =
                      item.contractQty > 0
                        ? Math.min(100, (item.plannedQtyToDate / item.contractQty) * 100)
                        : 0;
                    const weightShare =
                      totalWeight > 0 ? (item.weightFactor / totalWeight) * 100 : 0;

                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          "transition-colors hover:bg-slate-50/80",
                          editingId === item.id && "bg-blue-50/60"
                        )}
                      >
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                              {item.itemCode}
                            </span>
                            {item.equipmentOrTag && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-indigo-700">
                                {item.equipmentOrTag}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm font-medium text-foreground">
                            {item.description}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {WBS_DISCIPLINE_LABELS[item.discipline]}
                          </p>
                          <LinkedFieldList records={linksByItem.get(item.id) ?? []} />
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-blue-800">
                            {item.wbsCode}
                          </span>
                          <p className="mt-1 max-w-[160px] truncate text-xs text-muted-foreground">
                            {item.wbsName}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono text-xs">
                          <span className="font-semibold text-foreground">
                            {item.contractQty.toLocaleString("id-ID")}
                          </span>{" "}
                          <span className="text-muted-foreground">{item.uom}</span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono text-xs">
                          <span className="font-semibold text-foreground">
                            {item.plannedQtyToDate.toLocaleString("id-ID")}
                          </span>{" "}
                          <span className="text-muted-foreground">{item.uom}</span>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {plannedPct.toFixed(1)}% plan
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono text-xs">
                          <span className="font-semibold text-foreground">
                            {item.weightFactor}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {weightShare.toFixed(1)}% bobot
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 align-top">
                          <span
                            className={cn(
                              "inline-flex rounded border px-2 py-0.5 text-xs font-medium",
                              statusMeta.badgeClass
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        </td>

                        {canWrite && (
                          <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => startEdit(item)}
                                aria-label={`Edit ${item.itemCode}`}
                                title="Edit Work Item"
                                className="h-8 px-2"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => handleDelete(item)}
                                aria-label={`Hapus ${item.itemCode}`}
                                title="Hapus Work Item"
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
          </div>
        )}
      </section>
    </div>
  );
}
