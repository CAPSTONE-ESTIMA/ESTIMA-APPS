"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { searchDashboard, type ModuleSummary, type SearchableRecord } from "@/lib/dashboard-kpi";

interface DashboardModulesProps {
  projectCode: string;
  modules: ModuleSummary[];
  searchIndex: SearchableRecord[];
}

function ModuleCard({ module }: { module: ModuleSummary }) {
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold">{module.title}</span>
        {module.href && <ArrowUpRight className="size-4 shrink-0 text-slate-400" aria-hidden />}
      </span>
      <span className="mt-2 block font-mono text-lg font-semibold">{module.metric}</span>
      <span className="mt-1 block text-xs leading-5 text-muted-foreground">{module.detail}</span>
    </>
  );
  return module.href ? (
    <Link href={module.href} className="block rounded-md border bg-white p-4 hover:border-slate-400">
      {body}
    </Link>
  ) : (
    <div className="rounded-md border bg-white p-4">{body}</div>
  );
}

/** Ringkasan "Semua Modul" proyek aktif dengan pencarian modul dan data (refinement notulensi). */
export function DashboardModules({ projectCode, modules, searchIndex }: DashboardModulesProps) {
  const [query, setQuery] = useState("");
  const result = useMemo(() => searchDashboard(query, modules, searchIndex), [query, modules, searchIndex]);
  const isSearching = query.trim().length > 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Semua Modul <span className="text-sm font-normal text-muted-foreground">{projectCode}</span>
        </h2>
        <label className="relative w-full sm:w-80">
          <span className="sr-only">Cari modul atau data</span>
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari modul, kode, atau nama data"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </label>
      </div>

      {result.modules.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {result.modules.map((module) => (
            <ModuleCard key={module.slug} module={module} />
          ))}
        </div>
      )}

      {isSearching && result.records.length > 0 && (
        <div className="rounded-md border bg-white">
          <p className="border-b px-4 py-2.5 text-xs text-muted-foreground">
            {result.totalRecords > result.records.length
              ? `Menampilkan ${result.records.length} dari ${result.totalRecords} data yang cocok`
              : `${result.totalRecords} data yang cocok`}
          </p>
          <ul className="divide-y divide-border">
            {result.records.map((record) => (
              <li key={record.id}>
                <Link href={record.href} className="flex items-center gap-4 px-4 py-2.5 text-sm hover:bg-slate-50">
                  <span className="w-28 shrink-0 font-mono text-xs font-semibold">{record.code}</span>
                  <span className="min-w-0 flex-1 truncate">{record.label}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{record.moduleTitle}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isSearching && result.modules.length === 0 && result.records.length === 0 && (
        <p className="rounded-md border bg-white p-6 text-center text-sm text-muted-foreground">
          Tidak ada modul atau data yang cocok dengan &ldquo;{query.trim()}&rdquo;.
        </p>
      )}
    </section>
  );
}
