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
