import { z } from "zod";

export const wbsNodeTypeValues = ["area", "work_package", "discipline"] as const;
export type WbsNodeType = (typeof wbsNodeTypeValues)[number];

export const wbsDisciplineValues = ["scaffolding", "insulation", "general"] as const;
export type WbsDiscipline = (typeof wbsDisciplineValues)[number];

export const WBS_NODE_TYPE_META: Record<
  WbsNodeType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  area: {
    label: "Area / Unit",
    shortLabel: "Area",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  work_package: {
    label: "Work Package",
    shortLabel: "Work Package",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-800",
  },
  discipline: {
    label: "Discipline",
    shortLabel: "Discipline",
    badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
  },
};

export const WBS_DISCIPLINE_LABELS: Record<WbsDiscipline, string> = {
  scaffolding: "Scaffolding",
  insulation: "Insulation",
  general: "General / Multi-Discipline",
};

export const wbsNodeInputSchema = z.object({
  parentId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  code: z
    .string()
    .trim()
    .min(2, "Kode WBS minimal 2 karakter.")
    .max(40, "Kode WBS maksimal 40 karakter.")
    .transform((v) => v.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(2, "Nama node WBS minimal 2 karakter.")
    .max(160, "Nama node WBS maksimal 160 karakter."),
  nodeType: z.enum(wbsNodeTypeValues),
  discipline: z.enum(wbsDisciplineValues),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export type WbsNodeInput = z.input<typeof wbsNodeInputSchema>;
export type ParsedWbsNodeInput = z.output<typeof wbsNodeInputSchema>;

export interface WbsNodeRecord {
  id: string;
  projectId: string;
  parentId: string | null;
  code: string;
  name: string;
  nodeType: WbsNodeType;
  discipline: WbsDiscipline;
  sortOrder: number;
  childCount: number;
  workItemCount: number;
  createdAt: string;
  updatedAt: string;
}
