// Data contoh untuk WBS, Work Item, progress, spesifikasi insulasi, mutasi material, dan timesheet.
// Dipanggil oleh scripts/seed.mjs di dalam satu transaksi. Baris yang sudah ada tidak diubah.
import { randomUUID } from "node:crypto";

const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const round2 = (n) => Math.round(n * 100) / 100;

/** Label minggu ISO, mis. "W50-2026" (format yang sama dengan placeholder form progress). */
export function isoWeekLabel(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `W${String(week).padStart(2, "0")}-${d.getUTCFullYear()}`;
}

// [code, parent, name, type, discipline]
const WBS_FULL = [
  ["A100", null, "Unit 100 - CDU", "area", "general"],
  ["A200", null, "Unit 200 - HTU", "area", "general"],
  ["A300", null, "Tank Farm & Utilities", "area", "general"],
  ["WP-SCF-01", "A100", "Scaffolding Unit 100", "work_package", "scaffolding"],
  ["WP-INS-01", "A100", "Hot Insulation Unit 100", "work_package", "insulation"],
  ["WP-SCF-02", "A200", "Scaffolding Unit 200", "work_package", "scaffolding"],
  ["WP-INS-02", "A200", "Cold Insulation Unit 200", "work_package", "insulation"],
  ["WP-CLD-01", "A300", "Cladding & Tank Insulation", "work_package", "insulation"],
];

// weekly: porsi Contract Qty yang disetujui per minggu; pending: porsi yang masih menunggu review.
const ITEMS_FULL = [
  { code: "WI-SCF-101", wbs: "WP-SCF-01", tag: "V-101", desc: "Erection scaffold tower V-101", disc: "scaffolding", uom: "m3", qty: 420, weight: 10, planned: 1, weekly: [0.3, 0.4, 0.3], pending: 0 },
  { code: "WI-SCF-102", wbs: "WP-SCF-01", tag: "PR-01", desc: "Erection scaffold pipe rack PR-01", disc: "scaffolding", uom: "m3", qty: 680, weight: 12, planned: 0.85, weekly: [0.15, 0.2, 0.15, 0.15, 0.1], pending: 0.1 },
  { code: "WI-SCF-103", wbs: "WP-SCF-01", tag: "E-104", desc: "Dismantle scaffold area E-104", disc: "scaffolding", uom: "m3", qty: 260, weight: 5, planned: 0.4, weekly: [0, 0, 0, 0.2, 0.15], pending: 0.1 },
  { code: "WI-INS-101", wbs: "WP-INS-01", tag: '8"-P-1203-A1', desc: 'Insulasi hot piping 8" Rockwool 50 mm + Al cladding', disc: "insulation", uom: "m2", qty: 147, weight: 14, planned: 0.8, weekly: [0.1, 0.15, 0.2, 0.15, 0.1], pending: 0.12 },
  { code: "WI-INS-102", wbs: "WP-INS-01", tag: '4"-P-1118-A1', desc: 'Insulasi hot piping 4" Rockwool 50 mm + Al cladding', disc: "insulation", uom: "m2", qty: 82, weight: 9, planned: 0.7, weekly: [0, 0.15, 0.2, 0.2, 0.2], pending: 0.05 },
  { code: "WI-INS-103", wbs: "WP-INS-01", tag: "V-101", desc: "Insulasi vessel V-101 Calcium Silicate 75 mm", disc: "insulation", uom: "m2", qty: 96, weight: 10, planned: 0.6, weekly: [0, 0, 0.1, 0.2, 0.15], pending: 0.1 },
  { code: "WI-SCF-201", wbs: "WP-SCF-02", tag: "R-201", desc: "Erection scaffold reactor R-201", disc: "scaffolding", uom: "m3", qty: 540, weight: 10, planned: 0.75, weekly: [0.1, 0.2, 0.2, 0.15, 0.15], pending: 0 },
  // Realisasi melampaui kontrak: contoh overrun yang sudah diklasifikasi.
  { code: "WI-SCF-202", wbs: "WP-SCF-02", tag: "C-202", desc: "Scaffold akses compressor C-202", disc: "scaffolding", uom: "m3", qty: 150, weight: 4, planned: 1, weekly: [0.4, 0.4, 0.25], pending: 0, overrunWeek: 2 },
  { code: "WI-INS-201", wbs: "WP-INS-02", tag: '6"-C-2107-B1', desc: 'Insulasi cold piping 6" PIR 40 mm + SS cladding', disc: "insulation", uom: "m2", qty: 88, weight: 9, planned: 0.5, weekly: [0, 0, 0.1, 0.15, 0.1], pending: 0.15 },
  { code: "WI-INS-202", wbs: "WP-INS-02", tag: "E-205", desc: "Insulasi heat exchanger E-205 PIR 50 mm", disc: "insulation", uom: "m2", qty: 54, weight: 6, planned: 0.35, weekly: [0, 0, 0, 0.15, 0.1], pending: 0 },
  { code: "WI-CLD-301", wbs: "WP-CLD-01", tag: "T-301", desc: "Insulasi + cladding shell storage tank T-301", disc: "insulation", uom: "m2", qty: 640, weight: 8, planned: 0.3, weekly: [0, 0, 0.05, 0.1, 0.1], pending: 0.05, returnedWeek: 5 },
  { code: "WI-CLD-302", wbs: "WP-CLD-01", tag: "T-302", desc: "Insulasi + cladding roof storage tank T-302", disc: "insulation", uom: "m2", qty: 210, weight: 3, planned: 0, weekly: [], pending: 0, status: "on_hold" },
];

// Item insulasi dengan kategori, ukuran pipa, dan OD lengkap sesuai template client.
const INSULATION_FULL = [
  ["INS-101", "WI-INS-101", "Unit 100 - CDU", "WP-INS-01", '8"-P-1203-A1', "hot", "Rockwool", 50, "Aluminium 0.7 mm", "piping", '8"', 200, null, 120, "m", 425000, "cladding_installed", 80],
  ["INS-102", "WI-INS-101", "Unit 100 - CDU", "WP-INS-01", '8"-P-1203-A1', "hot", "Rockwool", 50, "Aluminium 0.7 mm", "fittings", '8"', 200, 12, 18, "m", 465000, "insulation_installed", 55],
  ["INS-103", "WI-INS-101", "Unit 100 - CDU", "WP-INS-01", 'GV-1203 8"', "hot", "Rockwool", 50, "Aluminium 0.7 mm", "valves", '8"', 200, 6, 6, "pcs", 510000, "surface_ready", 25],
  ["INS-104", "WI-INS-102", "Unit 100 - CDU", "WP-INS-01", '4"-P-1118-A1', "hot", "Rockwool", 50, "Aluminium 0.7 mm", "piping", '4"', 100, null, 110, "m", 425000, "cladding_installed", 80],
  ["INS-105", "WI-INS-102", "Unit 100 - CDU", "WP-INS-01", '4"-P-1118-A1', "hot", "Rockwool", 50, "Aluminium 0.7 mm", "fittings", '4"', 100, 8, 14, "m", 465000, "insulation_installed", 55],
  ["INS-106", "WI-INS-103", "Unit 100 - CDU", "WP-INS-01", "V-101", "hot", "Calcium Silicate", 75, "Aluminium 0.7 mm", "vessel", null, null, 1, 96, "m2", 540000, "insulation_installed", 55],
  ["INS-107", "WI-INS-201", "Unit 200 - HTU", "WP-INS-02", '6"-C-2107-B1', "cold", "PIR Foam", 40, "SS 304 0.5 mm", "piping", '6"', 150, null, 122, "m", 690000, "insulation_installed", 55],
  ["INS-108", "WI-INS-202", "Unit 200 - HTU", "WP-INS-02", "E-205", "cold", "PIR Foam", 50, "SS 304 0.5 mm", "process_package", null, null, 1, 54, "m2", 690000, "surface_ready", 25],
  ["INS-109", "WI-CLD-301", "Tank Farm", "WP-CLD-01", "T-301", "hot", "Rockwool", 75, "Aluminium 0.7 mm", "storage_tank", null, null, 1, 640, "m2", 395000, "material_ready", 10],
  ["INS-110", "WI-CLD-302", "Tank Farm", "WP-CLD-01", "T-302", "personnel_protection", "Rockwool", 50, "Aluminium 0.7 mm", "storage_tank", null, null, 1, 210, "m2", 395000, "not_started", 0],
];

const SMALL_WBS = new Set(["A200", "WP-SCF-02", "WP-INS-02"]);

export async function seedProgress(tx, { projectId, adminId, usersByRole, start, today, small }) {
  const wbs = small ? WBS_FULL.filter(([code]) => SMALL_WBS.has(code)) : WBS_FULL;
  const items = small ? ITEMS_FULL.filter((i) => SMALL_WBS.has(i.wbs)) : ITEMS_FULL;
  const itemCodes = new Set(items.map((i) => i.code));
  const insulation = INSULATION_FULL.filter((r) => itemCodes.has(r[1]));
  const counts = { wbs_nodes: 0, work_items: 0, insulation_samples: 0, progress_entries: 0, material_transactions: 0, manpower_timesheets: 0 };
  const base = { project_id: projectId, created_by: usersByRole.project_control ?? adminId };

  // WBS: induk disisipkan lebih dulu sesuai urutan daftar.
  const nodeIds = new Map();
  for (const [index, [code, parent, name, nodeType, discipline]] of wbs.entries()) {
    const inserted = await tx`INSERT INTO wbs_nodes ${tx({ id: randomUUID(), ...base, parent_id: parent ? nodeIds.get(parent) : null, code, name, node_type: nodeType, discipline, sort_order: index * 10 })}
      ON CONFLICT (project_id, code) DO NOTHING RETURNING id`;
    counts.wbs_nodes += inserted.length;
    const [node] = await tx`SELECT id FROM wbs_nodes WHERE project_id = ${projectId} AND code = ${code}`;
    nodeIds.set(code, node.id);
  }

  const itemIds = new Map();
  for (const item of items) {
    const [created] = await tx`INSERT INTO work_items ${tx({
      id: randomUUID(), ...base, wbs_node_id: nodeIds.get(item.wbs), item_code: item.code, equipment_or_tag: item.tag, description: item.desc,
      discipline: item.disc, uom: item.uom, contract_qty: item.qty, weight_factor: item.weight, planned_qty_to_date: round2(item.qty * item.planned), status: item.status ?? "active",
    })} ON CONFLICT (project_id, item_code) DO NOTHING RETURNING id`;
    const [row] = await tx`SELECT id FROM work_items WHERE project_id = ${projectId} AND item_code = ${item.code}`;
    itemIds.set(item.code, row.id);
    if (!created) continue;
    counts.work_items += 1;

    // Enam minggu terakhir: minggu 1-5 sudah direview, minggu 6 masih Diajukan.
    const dateOf = (week) => {
      const date = addDays(today, -3 - 7 * (6 - week));
      return date < start ? start : date;
    };
    const entry = (week, share, extra) => {
      const date = dateOf(week);
      return {
        id: randomUUID(), project_id: projectId, work_item_id: row.id, period_label: isoWeekLabel(date), entry_date: date,
        qty_this_period: round2(item.qty * share), evidence_url: `https://example.com/evidence/${item.code}-${date}.jpg`,
        remarks: `Progress lapangan ${item.tag}`, overrun_classification: "none", status: "approved", review_notes: null,
        reviewed_by: usersByRole.project_control ?? adminId, reviewed_at: new Date(`${addDays(date, 1)}T03:00:00Z`),
        created_by: usersByRole.supervisor ?? adminId, ...extra,
      };
    };
    const entries = item.weekly.flatMap((share, i) =>
      share > 0 ? [entry(i + 1, share, i === item.overrunWeek ? { overrun_classification: "variation", remarks: "Tambahan akses sesuai permintaan client" } : {})] : []
    );
    if (item.returnedWeek) entries.push(entry(item.returnedWeek, 0.08, { status: "returned", review_notes: "Foto evidence tidak menunjukkan area yang dilaporkan. Lampirkan ulang." }));
    if (item.pending > 0) entries.push(entry(6, item.pending, { status: "submitted", reviewed_by: null, reviewed_at: null }));
    if (entries.length) {
      await tx`INSERT INTO progress_entries ${tx(entries)}`;
      counts.progress_entries += entries.length;
    }
  }

  for (const [code, itemCode, area, wp, line, type, material, thk, cladding, category, size, od, count, qty, unit, rate, status, progress] of insulation) {
    const inserted = await tx`INSERT INTO insulation_works ${tx({
      id: randomUUID(), ...base, work_code: code, area, work_package: wp, equipment_or_line: line, insulation_type: type, material, thickness_mm: thk, cladding_type: cladding,
      equipment_category: category, pipe_size_inch: size, pipe_od_mm: od, item_count: count, quantity: qty, unit, unit_rate: rate, status, progress_percent: progress, work_item_id: itemIds.get(itemCode),
    })} ON CONFLICT (project_id, work_code) DO NOTHING RETURNING id`;
    counts.insulation_samples += inserted.length;
  }

  // Tautkan beberapa scaffold contoh yang belum bertaut ke Work Item scaffolding.
  const scaffoldItems = items.filter((i) => i.disc === "scaffolding");
  for (const [i, item] of scaffoldItems.entries()) {
    const code = `SCF-${String(i + 1).padStart(3, "0")}`;
    await tx`UPDATE scaffolds SET work_item_id = ${itemIds.get(item.code)} WHERE project_id = ${projectId} AND scaffold_code = ${code} AND work_item_id IS NULL AND created_by = ${adminId}`;
  }

  // Mutasi gudang: total issue dikurangi return selalu sama dengan stock_issued pada register.
  const [{ count: txCount }] = await tx`SELECT count(*)::int AS count FROM material_transactions WHERE project_id = ${projectId}`;
  if (txCount === 0) {
    const mats = await tx`SELECT id, stock_issued FROM materials WHERE project_id = ${projectId} AND stock_issued > 5 ORDER BY material_code LIMIT 8`;
    const warehouse = usersByRole.warehouse ?? adminId;
    const supervisor = usersByRole.supervisor ?? adminId;
    const linkable = items.filter((i) => i.status !== "on_hold");
    const rows = [];
    for (const [i, mat] of mats.entries()) {
      const workItemId = itemIds.get(linkable[i % linkable.length].code);
      const at = (days) => new Date(`${addDays(today, days)}T02:00:00Z`);
      const requestId = randomUUID();
      const returned = i % 3 === 0 ? 5 : 0;
      const line = { project_id: projectId, material_id: mat.id, work_item_id: workItemId };
      const issued = mat.stock_issued + returned;
      rows.push({ id: requestId, ...line, type: "request", qty: issued, status: "fulfilled", request_id: null, notes: "Kebutuhan minggu berjalan", created_by: supervisor, created_at: at(-14) });
      rows.push({ id: randomUUID(), ...line, type: "issue", qty: issued, status: "posted", request_id: requestId, notes: "Serah terima ke supervisor", created_by: warehouse, created_at: at(-13) });
      if (returned) rows.push({ id: randomUUID(), ...line, type: "return", qty: returned, status: "posted", request_id: null, notes: "Sisa material dikembalikan", created_by: warehouse, created_at: at(-4) });
      if (i % 4 === 1) rows.push({ id: randomUUID(), ...line, type: "request", qty: 10, status: "pending", request_id: null, notes: "Kebutuhan minggu depan", created_by: supervisor, created_at: at(-1) });
    }
    if (rows.length) {
      // Request lebih dulu karena issue menautkan request.
      rows.sort((a, b) => Number(b.type === "request") - Number(a.type === "request"));
      await tx`INSERT INTO material_transactions ${tx(rows)}`;
      counts.material_transactions = rows.length;
    }
  }

  // Timesheet 10 hari kerja untuk 12 personel; total jam di register ikut bertambah seperti pada aplikasi.
  const [{ count: sheetCount }] = await tx`SELECT count(*)::int AS count FROM manpower_timesheets WHERE project_id = ${projectId}`;
  if (sheetCount === 0) {
    const people = await tx`SELECT id FROM manpower_records WHERE project_id = ${projectId} AND status = 'active' ORDER BY employee_code LIMIT 12`;
    const rows = [];
    for (const [i, person] of people.entries()) {
      for (let day = 1; day <= 12; day += 1) {
        const date = addDays(today, -day);
        if (date < start || new Date(`${date}T00:00:00Z`).getUTCDay() === 0) continue;
        rows.push({ id: randomUUID(), project_id: projectId, manpower_id: person.id, work_date: date, regular_hours: 8, overtime_hours: (i + day) % 4 === 0 ? 2 : 0, notes: null, created_by: usersByRole.supervisor ?? adminId });
      }
    }
    if (rows.length) {
      await tx`INSERT INTO manpower_timesheets ${tx(rows)}`;
      await tx`UPDATE manpower_records m SET regular_hours_total = m.regular_hours_total + t.reg, overtime_hours_total = m.overtime_hours_total + t.ot
        FROM (SELECT manpower_id, sum(regular_hours) AS reg, sum(overtime_hours) AS ot FROM manpower_timesheets WHERE project_id = ${projectId} GROUP BY manpower_id) t
        WHERE m.id = t.manpower_id`;
      counts.manpower_timesheets = rows.length;
    }
  }
  return counts;
}
