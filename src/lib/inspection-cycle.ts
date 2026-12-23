/**
 * Aturan siklus inspeksi scaffold terhadap durasi proyek (SCRUM-81).
 *
 * Siklus yang lebih panjang dari durasi proyek berarti jadwal inspeksi berikutnya selalu jatuh
 * setelah proyek selesai, sehingga peringatan overdue tidak pernah muncul.
 */

const DAY_MS = 86_400_000;

/** Durasi proyek dalam hari kalender, inklusif tanggal mulai dan selesai. `null` bila belum lengkap. */
export function projectDurationDays(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): number | null {
  if (!startDate || !endDate) return null;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / DAY_MS) + 1;
}

/** Pesan kesalahan bila siklus melebihi durasi proyek, atau `null` bila valid. */
export function inspectionCycleError(
  cycleDays: number,
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string | null {
  const duration = projectDurationDays(startDate, endDate);
  if (duration === null || cycleDays <= duration) return null;
  return `Siklus inspeksi scaffold (${cycleDays} hari) tidak boleh melebihi durasi proyek (${duration} hari).`;
}

/** Siklus bawaan untuk proyek baru, dibatasi durasi proyek bila tanggalnya sudah diisi. */
export function clampInspectionCycle(
  cycleDays: number,
  startDate: string | null | undefined,
  endDate: string | null | undefined
): number {
  const duration = projectDurationDays(startDate, endDate);
  return duration === null ? cycleDays : Math.min(cycleDays, duration);
}
