import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  cancelMaterialRequestRecord,
  createMaterialRecord,
  createMaterialRequestRecord,
  deleteMaterialRecord,
  findMaterialTransaction,
  listMaterialTransactionsByProject,
  listMaterialsByProject,
  postMaterialMovementRecord,
  updateMaterialLifecycleRecord,
  updateMaterialRecord,
} from "@/server/repositories/material.repository";
import {
  materialInputSchema,
  materialMovementInputSchema,
  materialRequestInputSchema,
  type MaterialInput,
  type MaterialItem,
  type MaterialLifecycle,
  type MaterialMovementInput,
  type MaterialRequestInput,
  type MaterialTransactionItem,
} from "@/features/materials/schema";
import {
  MATERIAL_REQUEST_ROLES,
  MATERIAL_WAREHOUSE_ROLES,
  canPostMaterialMovement,
  canRequestMaterial,
} from "@/lib/material-rules";

/** Harus sama dengan `canWrite` di materials-view.tsx. */
const WRITE_ROLES = ["manager", "project_control", "planner", "supervisor", "warehouse"] as const;

export async function listProjectMaterials(projectId: string): Promise<MaterialItem[]> {
  await requireProjectAccess(projectId);
  const rows = await listMaterialsByProject(projectId);
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createMaterial(projectId: string, rawInput: MaterialInput) {
  const { session } = await requireProjectAccess(projectId, [...WRITE_ROLES]);
  const parsed = materialInputSchema.parse(rawInput);
  return createMaterialRecord(projectId, session.user.id, parsed);
}

export async function updateMaterial(projectId: string, materialId: string, rawInput: MaterialInput) {
  const { session } = await requireProjectAccess(projectId, [...WRITE_ROLES]);
  const parsed = materialInputSchema.parse(rawInput);
  return updateMaterialRecord(projectId, materialId, session.user.id, parsed);
}

export async function updateMaterialLifecycle(
  projectId: string,
  materialId: string,
  lifecycleStatus: MaterialLifecycle
) {
  const { session } = await requireProjectAccess(projectId, [...WRITE_ROLES]);
  return updateMaterialLifecycleRecord(projectId, materialId, session.user.id, lifecycleStatus);
}

export async function deleteMaterial(projectId: string, materialId: string) {
  const { session } = await requireProjectAccess(projectId, ["manager"]);
  return deleteMaterialRecord(projectId, materialId, session.user.id);
}

/* ---------------- Permintaan & Mutasi Gudang (SCRUM-67/68) ---------------- */

export async function listProjectMaterialTransactions(projectId: string): Promise<MaterialTransactionItem[]> {
  await requireProjectAccess(projectId);
  const rows = await listMaterialTransactionsByProject(projectId);
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function requestMaterial(projectId: string, rawInput: MaterialRequestInput) {
  const { session, membership } = await requireProjectAccess(projectId, [...MATERIAL_REQUEST_ROLES]);
  const guard = canRequestMaterial(membership.role);
  if (!guard.ok) throw new Error(guard.reason);
  const parsed = materialRequestInputSchema.parse(rawInput);
  return createMaterialRequestRecord(projectId, session.user.id, parsed);
}

export async function cancelMaterialRequest(projectId: string, transactionId: string, reason: string) {
  const { session, membership } = await requireProjectAccess(projectId);
  const existing = await findMaterialTransaction(projectId, transactionId);
  if (!existing || existing.type !== "request") throw new Error("Permintaan material tidak ditemukan.");
  const isOwner = existing.createdBy === session.user.id;
  if (!isOwner && !["warehouse", "manager"].includes(membership.role)) {
    throw new Error("Hanya pengaju, Warehouse, atau Project Manager yang dapat membatalkan permintaan.");
  }
  return cancelMaterialRequestRecord(projectId, transactionId, session.user.id, reason);
}

export async function postMaterialMovement(projectId: string, rawInput: MaterialMovementInput) {
  const { session, membership } = await requireProjectAccess(projectId, [...MATERIAL_WAREHOUSE_ROLES]);
  const guard = canPostMaterialMovement(membership.role);
  if (!guard.ok) throw new Error(guard.reason);
  const parsed = materialMovementInputSchema.parse(rawInput);
  return postMaterialMovementRecord(projectId, session.user.id, parsed);
}
