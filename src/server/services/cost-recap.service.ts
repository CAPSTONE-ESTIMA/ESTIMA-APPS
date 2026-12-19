import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import { findProjectConfiguration } from "@/server/repositories/progress.repository";
import { normalizeProjectConfig, type CostBasis } from "@/features/project/schema";

/**
 * Basis tarif rekap biaya proyek (UC-18 — SCRUM-69). Semua anggota proyek (termasuk
 * Management) boleh membaca; tarif `null` tetap `null` ("Belum tersedia").
 */
export async function getProjectCostBasis(projectId: string): Promise<CostBasis> {
  await requireProjectAccess(projectId);
  const configuration = await findProjectConfiguration(projectId);
  return normalizeProjectConfig(configuration).costBasis;
}
