"use client";

import type { UseFormRegisterReturn } from "react-hook-form";
import type { WbsDiscipline, WorkItemOption } from "./schema";

interface WorkItemSelectProps {
  id: string;
  options: WorkItemOption[];
  registration: UseFormRegisterReturn;
  /** Work Items of this discipline are listed first (e.g. "insulation" on the insulation form). */
  preferredDiscipline: WbsDiscipline;
}

/** Optional "Work Item terkait" picker for scaffold / insulation forms (SCRUM-58). */
export function WorkItemSelect({ id, options, registration, preferredDiscipline }: WorkItemSelectProps) {
  const preferred = options.filter((o) => o.discipline === preferredDiscipline);
  const others = options.filter((o) => o.discipline !== preferredDiscipline);
  const label = (o: WorkItemOption) => `${o.itemCode} — ${o.description} (${o.uom})`;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
        Work Item terkait (opsional)
      </label>
      <select
        id={id}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
        {...registration}
      >
        <option value="">— Tidak ditautkan —</option>
        {preferred.length > 0 && (
          <optgroup label={`Disiplin ${preferredDiscipline}`}>
            {preferred.map((o) => (
              <option key={o.id} value={o.id}>
                {label(o)}
              </option>
            ))}
          </optgroup>
        )}
        {others.length > 0 && (
          <optgroup label="Disiplin lain">
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {label(o)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {options.length === 0
          ? "Belum ada Work Item di proyek ini. Tambahkan di modul WBS & Work Items."
          : "Menghubungkan pekerjaan lapangan ini ke Work Item WBS untuk perhitungan progress."}
      </p>
    </div>
  );
}
