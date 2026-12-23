import { ScaffTagBadge } from "./scaff-tag-badge";
import type { ScaffoldTagStatus } from "./schema";

/** Scaffold ID (uppercase) → ScaffTag saat ini, untuk modul yang merujuk scaffold lewat kode. */
export type ScaffoldTagMap = Record<string, ScaffoldTagStatus>;

/** Kode referensi QA/Punch List, dilengkapi ScaffTag bila kode itu unit scaffold terdaftar (SCRUM-81). */
export function ScaffoldReference({ code, tags }: { code: string; tags: ScaffoldTagMap }) {
  const tagStatus = tags[code.trim().toUpperCase()];
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 font-mono">
      <span>Ref: {code}</span>
      {tagStatus && <ScaffTagBadge tagStatus={tagStatus} className="px-1.5 py-0 text-[10px]" />}
    </span>
  );
}
