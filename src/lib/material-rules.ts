/**
 * Aturan Permintaan & Mutasi Gudang (PRD 4.8 — SCRUM-67/68).
 * Modul murni (tanpa DB) supaya bisa di-unit-test dengan node --test.
 */

export type MaterialGuard = { ok: true } | { ok: false; reason: string };

/** Role yang boleh mengajukan permintaan material lapangan (SCRUM-67). */
export const MATERIAL_REQUEST_ROLES = ["supervisor", "project_control", "manager"] as const;

export function canRequestMaterial(role: string): MaterialGuard {
  if (!(MATERIAL_REQUEST_ROLES as readonly string[]).includes(role)) {
    return { ok: false, reason: "Hanya Supervisor (atau PC/PM) yang dapat mengajukan permintaan material." };
  }
  return { ok: true };
}

/** Request yang masih terbuka dan perlu ditindaklanjuti Warehouse. */
export function isOpenRequest(tx: { type: string; status: string }): boolean {
  return tx.type === "request" && tx.status === "pending";
}

/** Role yang boleh mencatat mutasi gudang Issue / Return (SCRUM-68). */
export const MATERIAL_WAREHOUSE_ROLES = ["warehouse", "manager"] as const;

export function canPostMaterialMovement(role: string): MaterialGuard {
  if (!(MATERIAL_WAREHOUSE_ROLES as readonly string[]).includes(role)) {
    return { ok: false, reason: "Hanya Warehouse (atau PM) yang dapat mencatat Issue / Return material." };
  }
  return { ok: true };
}

export interface StockBalance {
  stockAvailable: number;
  stockIssued: number;
}

export type MovementType = "issue" | "return";

/** Toleransi pembulatan floating point (qty desimal mis. 0,1 + 0,2). */
const EPSILON = 1e-9;

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function fmt(value: number): string {
  return round(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });
}

/**
 * Validasi mutasi terhadap saldo saat ini.
 * - Issue ditolak jika melebihi stock_available.
 * - Return ditolak jika melebihi qty issued aktif (stock_issued).
 */
export function validateMovement(balance: StockBalance, type: MovementType, qty: number, unit = ""): MaterialGuard {
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, reason: "Qty harus lebih dari 0." };
  const suffix = unit ? ` ${unit}` : "";
  if (type === "issue" && qty > balance.stockAvailable + EPSILON) {
    return {
      ok: false,
      reason: `Issue ditolak: qty ${fmt(qty)}${suffix} melebihi saldo tersedia ${fmt(balance.stockAvailable)}${suffix}.`,
    };
  }
  if (type === "return" && qty > balance.stockIssued + EPSILON) {
    return {
      ok: false,
      reason: `Return ditolak: qty ${fmt(qty)}${suffix} melebihi qty issued aktif ${fmt(balance.stockIssued)}${suffix}.`,
    };
  }
  return { ok: true };
}

/** Saldo baru setelah mutasi. Lempar error bila mutasi tidak valid (tidak pernah negatif). */
export function applyMovement(balance: StockBalance, type: MovementType, qty: number): StockBalance {
  const guard = validateMovement(balance, type, qty);
  if (!guard.ok) throw new Error(guard.reason);
  const delta = type === "issue" ? qty : -qty;
  return {
    stockAvailable: Math.max(0, round(balance.stockAvailable - delta)),
    stockIssued: Math.max(0, round(balance.stockIssued + delta)),
  };
}
