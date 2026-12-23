"use client";

import { useState } from "react";
import Link from "next/link";
import { Layers, Thermometer } from "lucide-react";
import { SCAFFOLD_STATUS_META, type ScaffoldStatus } from "@/features/scaffolding/schema";
import { ScaffTagBadge } from "@/features/scaffolding/scaff-tag-badge";
import { INSULATION_STATUS_META, type InsulationStatus } from "@/features/insulation/schema";
import type { LinkedFieldRecord } from "./schema";

const COLLAPSED_LIMIT = 4;

/** Scaffold units & insulation items linked to one Work Item (SCRUM-58). */
export function LinkedFieldList({ records }: { records: LinkedFieldRecord[] }) {
  const [expanded, setExpanded] = useState(false);
  if (records.length === 0) return null;

  const scaffoldCount = records.filter((r) => r.kind === "scaffold").length;
  const insulationCount = records.length - scaffoldCount;
  const visible = expanded ? records : records.slice(0, COLLAPSED_LIMIT);

  return (
    <div className="mt-2 min-w-[240px] rounded-md border border-slate-200 bg-slate-50/70 p-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
        Tertaut: {scaffoldCount} scaffold · {insulationCount} insulasi
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {visible.map((r) => {
          const isScaffold = r.kind === "scaffold";
          const statusLabel = isScaffold
            ? SCAFFOLD_STATUS_META[r.status as ScaffoldStatus]?.label ?? r.status
            : INSULATION_STATUS_META[r.status as InsulationStatus]?.label ?? r.status;
          return (
            <li key={`${r.kind}-${r.id}`}>
              <Link
                href={isScaffold ? "/scaffolding" : "/insulation"}
                title={r.label}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-700 hover:border-blue-300 hover:text-blue-700"
              >
                {isScaffold ? <Layers className="size-3 text-amber-600" /> : <Thermometer className="size-3 text-orange-600" />}
                <span className="font-mono font-semibold">{r.code}</span>
                <span className="text-slate-500">
                  · {statusLabel}
                  {r.progressPercent !== null && ` ${r.progressPercent}%`}
                </span>
                {r.tagStatus && <ScaffTagBadge tagStatus={r.tagStatus} className="px-1 py-0 text-[10px]" />}
              </Link>
            </li>
          );
        })}
      </ul>
      {records.length > COLLAPSED_LIMIT && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 text-[11px] font-medium text-blue-700 hover:underline"
        >
          {expanded ? "Tampilkan lebih sedikit" : `+${records.length - COLLAPSED_LIMIT} lainnya`}
        </button>
      )}
    </div>
  );
}
