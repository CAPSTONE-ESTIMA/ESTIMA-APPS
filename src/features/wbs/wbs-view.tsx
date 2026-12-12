"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ClipboardList,
  CornerDownRight,
  FolderKanban,
  GitBranchPlus,
  Loader2,
  Lock,
  Network,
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
  WBS_NODE_TYPE_META,
  wbsDisciplineValues,
  wbsNodeTypeValues,
  type WbsDiscipline,
  type WbsNodeRecord,
  type WbsNodeType,
  type WorkItemRecord,
  type LinkedFieldRecord,
} from "./schema";
import {
  createWbsNodeAction,
  deleteWbsNodeAction,
  updateWbsNodeAction,
} from "./actions";
import { WorkItemsPanel } from "./work-items-panel";

interface WbsViewProps {
  activeProject: ProjectSummary | null;
  nodes: WbsNodeRecord[];
  workItems: WorkItemRecord[];
  fieldLinks: LinkedFieldRecord[];
}

interface FlattenedWbsNode {
  node: WbsNodeRecord;
  depth: number;
  parentCode: string | null;
}

function buildHierarchyRows(nodes: WbsNodeRecord[]): FlattenedWbsNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenByParent = new Map<string | null, WbsNodeRecord[]>();

  for (const node of nodes) {
    const parentKey = node.parentId && byId.has(node.parentId) ? node.parentId : null;
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(node);
    childrenByParent.set(parentKey, list);
  }

  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  }

  const result: FlattenedWbsNode[] = [];
  const visited = new Set<string>();

  function walk(parentId: string | null, depth: number) {
    const children = childrenByParent.get(parentId) ?? [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      const parent = child.parentId ? byId.get(child.parentId) : null;
      result.push({
        node: child,
        depth,
        parentCode: parent?.code ?? null,
      });
      walk(child.id, depth + 1);
    }
  }

  walk(null, 0);

  // Fallback for any orphaned cycle nodes
  for (const node of nodes) {
    if (!visited.has(node.id)) {
      result.push({ node, depth: 0, parentCode: null });
    }
  }

  return result;
}

function collectDescendantIds(nodes: WbsNodeRecord[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (node.parentId && result.has(node.parentId) && !result.has(node.id)) {
        result.add(node.id);
        changed = true;
      }
    }
  }
  return result;
}

export function WbsView({ activeProject, nodes, workItems, fieldLinks }: WbsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"nodes" | "items">("nodes");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [parentId, setParentId] = useState<string>("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nodeType, setNodeType] = useState<WbsNodeType>("area");
  const [discipline, setDiscipline] = useState<WbsDiscipline>("general");
  const [sortOrder, setSortOrder] = useState("10");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | WbsNodeType>("all");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const hierarchyRows = useMemo(() => buildHierarchyRows(nodes), [nodes]);

  const stats = useMemo(
    () => ({
      total: nodes.length,
      areas: nodes.filter((n) => n.nodeType === "area").length,
      workPackages: nodes.filter((n) => n.nodeType === "work_package").length,
      disciplines: nodes.filter((n) => n.nodeType === "discipline").length,
    }),
    [nodes]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hierarchyRows.filter(({ node }) => {
      if (typeFilter !== "all" && node.nodeType !== typeFilter) return false;
      if (!q) return true;
      return (
        node.code.toLowerCase().includes(q) ||
        node.name.toLowerCase().includes(q) ||
        node.nodeType.toLowerCase().includes(q) ||
        node.discipline.toLowerCase().includes(q)
      );
    });
  }, [hierarchyRows, search, typeFilter]);

  const validParentOptions = useMemo(() => {
    if (!editingId) return hierarchyRows;
    const forbidden = collectDescendantIds(nodes, editingId);
    return hierarchyRows.filter(({ node }) => !forbidden.has(node.id));
  }, [editingId, hierarchyRows, nodes]);

  if (!activeProject) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / WBS &amp; Work Items
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold">Work Breakdown Structure (WBS)</h1>
        </div>
        <section className="rounded-md border border-border bg-white p-10 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <FolderKanban className="size-6" />
          </div>
          <h2 className="text-base font-semibold">Pilih atau buat proyek terlebih dahulu</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Struktur hierarki WBS (Area, Work Package, Discipline) terikat pada proyek aktif.
          </p>
          <Button asChild className="mt-5">
            <Link href="/projects">
              Buka Modul Projects <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        </section>
      </div>
    );
  }

  const canWrite = ["manager", "project_control", "planner"].includes(activeProject.role);

  function resetForm() {
    setEditingId(null);
    setParentId("");
    setCode("");
    setName("");
    setNodeType("area");
    setDiscipline("general");
    setSortOrder(String((nodes.length + 1) * 10));
  }

  function startEdit(node: WbsNodeRecord) {
    setEditingId(node.id);
    setParentId(node.parentId ?? "");
    setCode(node.code);
    setName(node.name);
    setNodeType(node.nodeType);
    setDiscipline(node.discipline);
    setSortOrder(String(node.sortOrder));
    setFeedback(null);
  }

  function startAddChild(parent: WbsNodeRecord) {
    setEditingId(null);
    setParentId(parent.id);
    setCode(`${parent.code}.`);
    setName("");
    setNodeType(parent.nodeType === "area" ? "work_package" : "discipline");
    setDiscipline(parent.discipline);
    setSortOrder(String((parent.childCount + 1) * 10));
    setFeedback(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject) return;
    setFeedback(null);

    const payload = {
      parentId: parentId || undefined,
      code,
      name,
      nodeType,
      discipline,
      sortOrder: Number(sortOrder) || 0,
    };

    startTransition(async () => {
      const res = editingId
        ? await updateWbsNodeAction(activeProject.id, editingId, payload)
        : await createWbsNodeAction(activeProject.id, payload);

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      setFeedback({
        type: "success",
        text: editingId
          ? `Node WBS [${code.trim().toUpperCase()}] berhasil diperbarui dan dicatat di audit trail.`
          : `Node WBS [${code.trim().toUpperCase()}] berhasil ditambahkan ke proyek ${activeProject.code}.`,
      });
      resetForm();
      router.refresh();
    });
  }

  function handleDelete(node: WbsNodeRecord) {
    if (!activeProject) return;
    if (node.childCount > 0 || node.workItemCount > 0) {
      setFeedback({
        type: "error",
        text: `Node [${node.code}] tidak dapat dihapus karena masih memiliki ${node.childCount} sub-node dan ${node.workItemCount} Work Item.`,
      });
      return;
    }
    if (!window.confirm(`Hapus node WBS [${node.code}] ${node.name}?`)) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await deleteWbsNodeAction(activeProject.id, node.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingId === node.id) resetForm();
      setFeedback({
        type: "success",
        text: `Node WBS [${node.code}] berhasil dihapus dan dicatat di audit trail.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            ESTIMA / {activeProject.code} / WBS (UC-05)
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold text-foreground">
            Work Breakdown Structure (WBS)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Susun hierarki lingkup pekerjaan proyek (Area, Work Package, Discipline) sebagai fondasi perhitungan progress kanonik.
          </p>
        </div>
        <div className="rounded-md border border-border bg-white px-3.5 py-2 text-xs text-slate-600">
          Role Anda:{" "}
          <span className="font-mono font-semibold uppercase text-foreground">
            {activeProject.role.replace(/_/g, " ")}
          </span>
          {!canWrite && <span className="ml-1.5 text-slate-400">· Read-Only</span>}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Node WBS", value: stats.total, sub: `Area: ${stats.areas} · WP: ${stats.workPackages} · Disc: ${stats.disciplines}` },
          { label: "Work Items Kontrak", value: workItems.length, sub: `Tertaut ke struktur WBS ${activeProject.code}` },
          {
            label: "Total Weight Factor",
            value: Number(workItems.reduce((s, i) => s + i.weightFactor, 0).toFixed(2)),
            sub: "Akumulasi bobot progress fisik",
          },
          {
            label: "Work Item Aktif",
            value: workItems.filter((i) => i.status === "active").length,
            sub: `Completed: ${workItems.filter((i) => i.status === "completed").length} · On Hold: ${workItems.filter((i) => i.status === "on_hold").length}`,
          },
        ].map((item) => (
          <section key={item.label} className="rounded-md border border-border bg-white p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {item.label}
            </h2>
            <p className="mt-3 font-mono text-3xl font-semibold text-foreground">{item.value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{item.sub}</p>
          </section>
        ))}
      </div>

      {/* Sub-Tabs: Struktur WBS vs Work Items */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("nodes")}
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors",
            activeTab === "nodes"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          <Network className="size-3.5" />
          Struktur WBS ({nodes.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("items")}
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors",
            activeTab === "items"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-white text-slate-600 hover:bg-slate-50"
          )}
        >
          <ClipboardList className="size-3.5" />
          Work Items Kontrak ({workItems.length})
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between rounded-md border px-4 py-3 text-sm",
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline"
          >
            Tutup
          </button>
        </div>
      )}

      {activeTab === "items" ? (
        <WorkItemsPanel
          activeProject={activeProject}
          nodes={nodes}
          workItems={workItems}
          fieldLinks={fieldLinks}
          canWrite={canWrite}
          onFeedback={setFeedback}
        />
      ) : (
        <div className={cn("grid gap-6", canWrite ? "xl:grid-cols-[360px_1fr]" : "grid-cols-1")}>
        {/* Create / Edit WBS Node Form */}
        {canWrite && (
          <section className="h-fit rounded-md border border-border bg-white p-5">
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Network className="size-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">
                  {editingId ? "Edit Node WBS" : "Tambah Node WBS"}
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

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="wbs-parent"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Node Induk (Opsional)
                </label>
                <select
                  id="wbs-parent"
                  value={parentId}
                  disabled={isPending}
                  onChange={(e) => setParentId(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="">— Root (Tanpa Induk) —</option>
                  {validParentOptions.map(({ node, depth }) => (
                    <option key={node.id} value={node.id}>
                      {"\u00A0".repeat(depth * 3)}
                      {depth > 0 ? "└ " : ""}[{node.code}] {node.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Hanya menampilkan node pada proyek {activeProject.code}.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="wbs-code"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Kode WBS *
                  </label>
                  <input
                    id="wbs-code"
                    type="text"
                    required
                    disabled={isPending}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="WBS-1.1"
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm uppercase text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wbs-sort"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Urutan
                  </label>
                  <input
                    id="wbs-sort"
                    type="number"
                    min={0}
                    max={9999}
                    disabled={isPending}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 font-mono text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="wbs-name"
                  className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                >
                  Nama Node WBS *
                </label>
                <input
                  id="wbs-name"
                  type="text"
                  required
                  disabled={isPending}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Area Process Unit 100 / WP Scaffolding Tower"
                  className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-3 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="wbs-type"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Tipe Node *
                  </label>
                  <select
                    id="wbs-type"
                    value={nodeType}
                    disabled={isPending}
                    onChange={(e) => setNodeType(e.target.value as WbsNodeType)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
                  >
                    {wbsNodeTypeValues.map((t) => (
                      <option key={t} value={t}>
                        {WBS_NODE_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="wbs-discipline"
                    className="mb-1 block text-xs font-semibold uppercase text-slate-700"
                  >
                    Disiplin *
                  </label>
                  <select
                    id="wbs-discipline"
                    value={discipline}
                    disabled={isPending}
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
              </div>

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : editingId ? (
                  <Save className="size-4" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingId ? "Simpan Perubahan Node" : "Tambah Node WBS"}
              </Button>
            </form>
          </section>
        )}

        {/* WBS Hierarchy Table */}
        <section className="min-w-0 space-y-4">
          {/* Search & Type Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-white p-4">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau nama node WBS..."
                className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-foreground focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", ...wbsNodeTypeValues] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={cn(
                    "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                    typeFilter === t
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {t === "all" ? "Semua Tipe" : WBS_NODE_TYPE_META[t].shortLabel}
                </button>
              ))}
            </div>
          </div>

          {nodes.length === 0 ? (
            <div className="rounded-md border border-border bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                <Network className="size-6" />
              </div>
              <h2 className="text-base font-semibold text-foreground">
                Belum ada struktur WBS pada proyek ini
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                {canWrite
                  ? "Mulai buat node level Area, lalu tambahkan Work Package dan Discipline di bawahnya."
                  : "Project Control atau Project Manager belum menyusun hierarki WBS untuk proyek ini."}
              </p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="rounded-md border border-border bg-white p-8 text-center text-sm text-muted-foreground">
              Tidak ada node WBS yang cocok dengan filter pencarian.
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-border bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="px-4 py-3">Hierarki Kode &amp; Nama Node</th>
                      <th className="px-4 py-3">Tipe</th>
                      <th className="px-4 py-3">Disiplin</th>
                      <th className="px-4 py-3 text-center">Relasi</th>
                      {canWrite && <th className="px-4 py-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredRows.map(({ node, depth, parentCode }) => {
                      const typeMeta = WBS_NODE_TYPE_META[node.nodeType];
                      const isLocked = node.childCount > 0 || node.workItemCount > 0;

                      return (
                        <tr
                          key={node.id}
                          className={cn(
                            "transition-colors hover:bg-slate-50/80",
                            editingId === node.id && "bg-blue-50/60"
                          )}
                        >
                          <td className="px-4 py-3">
                            <div
                              className="flex items-start gap-2"
                              style={{ paddingLeft: `${Math.min(depth, 5) * 20}px` }}
                            >
                              {depth > 0 && (
                                <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                                    {node.code}
                                  </span>
                                  <span className="font-medium text-foreground">{node.name}</span>
                                </div>
                                {parentCode && (
                                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                                    Induk: {parentCode} · Urutan #{node.sortOrder}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={cn(
                                "inline-flex rounded border px-2 py-0.5 text-xs font-medium",
                                typeMeta.badgeClass
                              )}
                            >
                              {typeMeta.shortLabel}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                            {WBS_DISCIPLINE_LABELS[node.discipline]}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-center">
                            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-600">
                              <span
                                title="Jumlah sub-node anak"
                                className="rounded bg-slate-100 px-1.5 py-0.5"
                              >
                                {node.childCount} anak
                              </span>
                              <span
                                title="Jumlah Work Item tertaut"
                                className="rounded bg-slate-100 px-1.5 py-0.5"
                              >
                                {node.workItemCount} item
                              </span>
                            </div>
                          </td>

                          {canWrite && (
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isPending}
                                  onClick={() => startAddChild(node)}
                                  title="Tambah sub-node di bawah node ini"
                                  className="h-8 px-2"
                                >
                                  <GitBranchPlus className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isPending}
                                  onClick={() => startEdit(node)}
                                  aria-label={`Edit ${node.code}`}
                                  title="Edit node WBS"
                                  className="h-8 px-2"
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isPending || isLocked}
                                  onClick={() => handleDelete(node)}
                                  aria-label={`Hapus ${node.code}`}
                                  title={
                                    isLocked
                                      ? "Tidak dapat dihapus karena masih memiliki sub-node atau Work Item"
                                      : "Hapus node WBS"
                                  }
                                  className={cn(
                                    "h-8 px-2",
                                    isLocked
                                      ? "text-slate-400"
                                      : "text-red-600 hover:bg-red-50 hover:text-red-700"
                                  )}
                                >
                                  {isLocked ? (
                                    <Lock className="size-3.5" />
                                  ) : (
                                    <Trash2 className="size-3.5" />
                                  )}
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
      )}
    </div>
  );
}
