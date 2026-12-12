import { cn } from "@/lib/utils";
import { SCAFFOLD_TAG_META, type ScaffoldTagStatus } from "./schema";

interface ScaffTagBadgeProps {
  tagStatus: ScaffoldTagStatus;
  showFullLabel?: boolean;
  className?: string;
}

/**
 * Reusable ScaffTag badge ensuring consistent Green/Yellow/Red/None color coding
 * across Scaffolding Register, Form Modal, Dashboard, and Reports (SCRUM-54).
 */
export function ScaffTagBadge({
  tagStatus,
  showFullLabel = false,
  className,
}: ScaffTagBadgeProps) {
  const meta = SCAFFOLD_TAG_META[tagStatus] ?? SCAFFOLD_TAG_META.none;

  return (
    <span
      title={meta.label}
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold",
        meta.badgeClass,
        className
      )}
    >
      <span className={cn("size-2 shrink-0 rounded-full", meta.dotClass)} />
      {showFullLabel ? meta.label : meta.shortLabel}
    </span>
  );
}
