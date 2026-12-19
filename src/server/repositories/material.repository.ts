import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { materials, materialTransactions, user, workItems } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { MaterialInput, MaterialLifecycle, MaterialRequestInput } from "@/features/materials/schema";

export async function listMaterialsByProject(projectId: string) {
  return getDb()
    .select()
    .from(materials)
    .where(eq(materials.projectId, projectId))
    .orderBy(desc(materials.updatedAt), desc(materials.createdAt));
}

export async function createMaterialRecord(
  projectId: string,
  actorId: string,
  input: MaterialInput
) {
  const code = input.materialCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [created] = await tx
      .insert(materials)
      .values({
        projectId,
        materialCode: code,
        name: input.name.trim(),
        category: input.category,
        warehouse: input.warehouse.trim(),
        unit: input.unit.trim(),
        stockAvailable: input.stockAvailable,
        stockReserved: input.stockReserved,
        stockIssued: input.stockIssued,
        minStock: input.minStock,
        lifecycleStatus: input.lifecycleStatus,
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "material.created",
      entityType: "material",
      entityId: created.id,
      after: created,
      metadata: {
        materialCode: created.materialCode,
        stockAvailable: created.stockAvailable,
      },
    });

    return created;
  });
}

export async function updateMaterialRecord(
  projectId: string,
  materialId: string,
  actorId: string,
  input: MaterialInput
) {
  const code = input.materialCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(materials)
      .where(and(eq(materials.id, materialId), eq(materials.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(materials)
      .set({
        materialCode: code,
        name: input.name.trim(),
        category: input.category,
        warehouse: input.warehouse.trim(),
        unit: input.unit.trim(),
        stockAvailable: input.stockAvailable,
        stockReserved: input.stockReserved,
        stockIssued: input.stockIssued,
        minStock: input.minStock,
        lifecycleStatus: input.lifecycleStatus,
        notes: input.notes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(and(eq(materials.id, materialId), eq(materials.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Material tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "material.updated",
      entityType: "material",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: {
        materialCode: updated.materialCode,
        stockAvailable: updated.stockAvailable,
        lifecycleStatus: updated.lifecycleStatus,
      },
    });

    return updated;
  });
}

export async function updateMaterialLifecycleRecord(
  projectId: string,
  materialId: string,
  actorId: string,
  lifecycleStatus: MaterialLifecycle
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(materials)
      .where(and(eq(materials.id, materialId), eq(materials.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(materials)
      .set({ lifecycleStatus, updatedAt: new Date() })
      .where(and(eq(materials.id, materialId), eq(materials.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Material tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "material.lifecycle_changed",
      entityType: "material",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: { materialCode: updated.materialCode, lifecycleStatus },
    });

    return updated;
  });
}

export async function deleteMaterialRecord(projectId: string, materialId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [deleted] = await tx
      .delete(materials)
      .where(and(eq(materials.id, materialId), eq(materials.projectId, projectId)))
      .returning();

    if (!deleted) throw new Error("Material tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "material.deleted",
      entityType: "material",
      entityId: deleted.id,
      before: deleted,
      metadata: { materialCode: deleted.materialCode },
    });

    return deleted;
  });
}

/* ------------------------------------------------------------------ */
/* Permintaan & Mutasi Gudang — material_transactions                  */
/* ------------------------------------------------------------------ */

export async function listMaterialTransactionsByProject(projectId: string) {
  return getDb()
    .select({
      id: materialTransactions.id,
      projectId: materialTransactions.projectId,
      materialId: materialTransactions.materialId,
      materialCode: materials.materialCode,
      materialName: materials.name,
      unit: materials.unit,
      workItemId: materialTransactions.workItemId,
      workItemCode: workItems.itemCode,
      workItemDescription: workItems.description,
      type: materialTransactions.type,
      qty: materialTransactions.qty,
      status: materialTransactions.status,
      requestId: materialTransactions.requestId,
      notes: materialTransactions.notes,
      createdBy: materialTransactions.createdBy,
      createdByName: user.name,
      createdAt: materialTransactions.createdAt,
      updatedAt: materialTransactions.updatedAt,
    })
    .from(materialTransactions)
    .innerJoin(materials, eq(materials.id, materialTransactions.materialId))
    .leftJoin(workItems, eq(workItems.id, materialTransactions.workItemId))
    .leftJoin(user, eq(user.id, materialTransactions.createdBy))
    .where(eq(materialTransactions.projectId, projectId))
    .orderBy(desc(materialTransactions.createdAt));
}

/**
 * Supervisor mengajukan permintaan material (SCRUM-67).
 * Hanya menyimpan kebutuhan + Work Item terkait — saldo stok material TIDAK diubah.
 */
export async function createMaterialRequestRecord(
  projectId: string,
  actorId: string,
  input: MaterialRequestInput
) {
  return getDb().transaction(async (tx) => {
    const [material] = await tx
      .select({ id: materials.id, materialCode: materials.materialCode, unit: materials.unit })
      .from(materials)
      .where(and(eq(materials.id, input.materialId), eq(materials.projectId, projectId)))
      .limit(1);
    if (!material) throw new Error("Material tidak ditemukan pada proyek ini.");

    const [workItem] = await tx
      .select({ id: workItems.id, itemCode: workItems.itemCode })
      .from(workItems)
      .where(and(eq(workItems.id, input.workItemId), eq(workItems.projectId, projectId)))
      .limit(1);
    if (!workItem) throw new Error("Work Item tidak ditemukan pada proyek ini.");

    const [created] = await tx
      .insert(materialTransactions)
      .values({
        projectId,
        materialId: material.id,
        workItemId: workItem.id,
        type: "request",
        qty: input.qty,
        status: "pending",
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "material.requested",
      entityType: "material_transaction",
      entityId: created.id,
      after: created,
      metadata: {
        materialCode: material.materialCode,
        workItemCode: workItem.itemCode,
        qty: created.qty,
        unit: material.unit,
      },
    });

    return created;
  });
}

export async function findMaterialTransaction(projectId: string, transactionId: string) {
  const [row] = await getDb()
    .select()
    .from(materialTransactions)
    .where(and(eq(materialTransactions.id, transactionId), eq(materialTransactions.projectId, projectId)))
    .limit(1);
  return row ?? null;
}

/** Batalkan request yang masih pending (pengaju sendiri, Warehouse, atau PM). */
export async function cancelMaterialRequestRecord(
  projectId: string,
  transactionId: string,
  actorId: string,
  reason: string
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(materialTransactions)
      .where(and(eq(materialTransactions.id, transactionId), eq(materialTransactions.projectId, projectId)))
      .limit(1)
      .for("update");
    if (!existing || existing.type !== "request") throw new Error("Permintaan material tidak ditemukan.");
    if (existing.status !== "pending") throw new Error("Permintaan ini sudah ditindaklanjuti.");

    const note = reason.trim();
    const [updated] = await tx
      .update(materialTransactions)
      .set({
        status: "cancelled",
        notes: note ? [existing.notes, `Dibatalkan: ${note}`].filter(Boolean).join("\n") : existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(materialTransactions.id, existing.id))
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "material.request_cancelled",
      entityType: "material_transaction",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: { qty: updated.qty, reason: note || null },
    });

    return updated;
  });
}
