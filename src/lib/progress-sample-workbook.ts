/**
 * Generator contoh workbook import (PRD 2.2 / SCRUM-76).
 *
 * Kolomnya mengikuti preset referensi Project Shell, dan isinya adalah Work Item proyek
 * aktif. Qty contoh tidak pernah melebihi sisa Contract Qty, jadi file dapat langsung
 * diimport ulang tanpa baris Invalid maupun Warning.
 */
import ExcelJS from "exceljs";

/** Harus sama dengan preset Project Shell pada Import Profile (UC-15). */
export const PROJECT_SHELL_PRESET = {
  sheetName: "Progress",
  headerRow: 1,
  dataStartRow: 2,
  columns: {
    workItemCode: "TAG NO",
    equipmentOrTag: "Equipment No",
    description: "Description",
    contractQty: "Contract Qty",
    qtyDone: "Qty Done",
    uom: "UOM",
    date: "Date",
    remarks: "Remarks",
  },
} as const;

export interface SampleWorkItem {
  itemCode: string;
  equipmentOrTag: string | null;
  description: string;
  uom: string;
  contractQty: number;
  status: string;
  /** Approved + pending qty yang sudah tercatat. */
  recordedQty: number;
}

export interface SampleRow {
  workItemCode: string;
  equipmentOrTag: string;
  description: string;
  contractQty: number;
  qtyDone: number;
  uom: string;
  date: string;
  remarks: string;
}

const floor2 = (value: number) => Math.floor((value + 1e-9) * 100) / 100;

/** Satu baris per Work Item yang masih bisa menerima progress (tidak On Hold dan belum penuh). */
export function buildSampleRows(items: readonly SampleWorkItem[], date: string): SampleRow[] {
  return items.flatMap((item) => {
    if (item.status === "on_hold") return [];
    const remaining = floor2(item.contractQty - item.recordedQty);
    const qtyDone = Math.min(remaining, Math.max(0.01, floor2(item.contractQty * 0.05)));
    if (!(qtyDone > 0)) return [];
    return [
      {
        workItemCode: item.itemCode,
        equipmentOrTag: item.equipmentOrTag ?? "",
        description: item.description,
        contractQty: item.contractQty,
        qtyDone,
        uom: item.uom,
        date,
        remarks: "Contoh data import",
      },
    ];
  });
}

export function buildSampleWorkbook(projectLabel: string, rows: readonly SampleRow[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ESTIMA";
  const ws = wb.addWorksheet(PROJECT_SHELL_PRESET.sheetName, { views: [{ state: "frozen", ySplit: 1 }] });
  const widths = [16, 18, 46, 13, 11, 8, 13, 28];
  ws.columns = Object.entries(PROJECT_SHELL_PRESET.columns).map(([key, header], i) => ({ key, header, width: widths[i] }));
  ws.getRow(1).font = { name: "Arial", size: 10, bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9E1F2" } };
  ws.getColumn("contractQty").numFmt = "#,##0.00";
  ws.getColumn("qtyDone").numFmt = "#,##0.00";
  rows.forEach((row) => ws.addRow(row));

  const guide = wb.addWorksheet("Petunjuk");
  guide.getColumn(1).width = 100;
  [
    `Contoh workbook import ESTIMA untuk ${projectLabel}`,
    "Sheet Progress mengikuti preset Project Shell: header di baris 1, data mulai baris 2.",
    "Ubah kolom Qty Done dengan realisasi periode ini. Nilainya harus lebih besar dari 0.",
    "TAG NO harus sama dengan Item Code pada modul WBS & Work Items. Satu Work Item cukup satu baris.",
    "Date memakai format YYYY-MM-DD. Hapus baris yang tidak ada progresnya.",
    "Hasil import berstatus Diajukan dan tetap melalui review sebelum masuk Approved Actual.",
  ].forEach((text, i) => {
    guide.addRow([text]);
    guide.getRow(i + 1).font = { name: "Arial", size: 10, bold: i === 0 };
  });
  return wb;
}
