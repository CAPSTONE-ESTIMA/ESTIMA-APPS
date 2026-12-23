import type { ProgressReportTemplate } from "@/lib/progress-report";
import type { WeightBasis } from "@/features/project/schema";

export const WEIGHT_BASIS_LABELS: Record<WeightBasis, string> = {
  weight_factor: "Weight Factor",
  contract_qty: "Contract Qty",
};

export const PROGRESS_TEMPLATE_META: Record<
  ProgressReportTemplate,
  { label: string; description: string; sheets: string }
> = {
  weekly: {
    label: "Weekly Quantity Progress",
    description: "Kuantitas harian D-1 sampai D-7 per Work Item, lengkap dengan kumulatif dan sisa kontrak.",
    sheets: "1 sheet: W-n Quantity",
  },
  monthly: {
    label: "Monthly Quantity Progress",
    description: "Rekap empat minggu per Work Item untuk laporan bulanan client.",
    sheets: "1 sheet: M-n Quantity",
  },
  weighted: {
    label: "Weighted Progress",
    description: "Progress tertimbang proyek: Planned, Approved, Variance, dan Pending sesuai calculation rule.",
    sheets: "1 sheet: Weighted Progress",
  },
  full: {
    label: "Full Multi-Sheet Workbook",
    description: "Semua laporan dalam satu file, ditambah ringkasan dan daftar entri progress.",
    sheets: "Ringkasan, Quantity mingguan dan bulanan, Weighted, Entri",
  },
};
