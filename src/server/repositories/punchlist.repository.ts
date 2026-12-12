import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/server/db";
import { projectMembers, punchItems, user } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { PunchInput, PunchStatus } from "@/features/punchlist/schema";

const assignee = alias(user, "assignee");
const reworkBy = alias(user, "rework_by");

export async function listPunchByProject(projectId: string) {
  const rows = await getDb()
    .select({
      item: punchItems,
      assigneeName: assignee.name,
      reworkSubmittedByName: reworkBy.name,
    })
    .from(punchItems)
    .leftJoin(assignee, eq(assignee.id, punchItems.assigneeUserId))
    .leftJoin(reworkBy, eq(reworkBy.id, punchItems.reworkSubmittedBy))
    .where(eq(punchItems.projectId, projectId))
    .orderBy(asc(punchItems.dueDate), desc(punchItems.createdAt));
  return rows.map((r) => ({ ...r.item, assigneeName: r.assigneeName, reworkSubmittedByName: r.reworkSubmittedByName }));
}

/** Supervisor anggota proyek yang bisa ditugaskan sebagai pelaksana rework (SCRUM-62). */
export async function listPunchAssigneeOptions(projectId: string) {
  return getDb()
    .select({ userId: projectMembers.userId, name: user.name })
    .from(projectMembers)
    .innerJoin(user, eq(user.id, projectMembers.userId))
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.role, "supervisor")))
    .orderBy(asc(user.name));
}

export async function findPunchById(projectId: string, punchId: string) {
  const [row] = await getDb()
    .select()
    .from(punchItems)
    .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
    .limit(1);
  return row ?? null;
}

export async function submitPunchReworkRecord(
  projectId: string,
  punchId: string,
  actorId: string,
  reworkNotes: string,
  expectedStatus: string
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(punchItems)
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .limit(1)
      .for("update");
    if (!existing) throw new Error("Punch item tidak ditemukan.");
    if (existing.status !== expectedStatus) throw new Error("Status punch item sudah berubah. Muat ulang halaman.");

    const now = new Date();
    const [updated] = await tx
      .update(punchItems)
      .set({
        status: "ready_for_inspection",
        reworkNotes,
        reworkSubmittedAt: now,
        reworkSubmittedBy: actorId,
        updatedAt: now,
      })
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "punch.rework_submitted",
      entityType: "punch_item",
      entityId: updated.id,
      before: existing,
      after: updated,
      fields: ["status", "reworkNotes", "reworkSubmittedAt"],
      summary: `Rework ${updated.punchCode} selesai, siap verifikasi Inspector`,
      metadata: { punchCode: updated.punchCode, fromStatus: existing.status, status: updated.status },
    });
    return updated;
  });
}

export async function createPunchRecord(projectId: string, actorId: string, input: PunchInput) {
  const code = input.punchCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [created] = await tx
      .insert(punchItems)
      .values({
        projectId,
        punchCode: code,
        area: input.area.trim(),
        referenceCode: input.referenceCode.trim(),
        category: input.category,
        priority: input.priority,
        description: input.description.trim(),
        picName: input.picName.trim(),
        dueDate: input.dueDate.trim(),
        correctiveAction: input.correctiveAction?.trim() || null,
        assigneeUserId: input.assigneeUserId || null,
        status: input.status,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "punch.created",
      entityType: "punch_item",
      entityId: created.id,
      after: created,
      metadata: {
        punchCode: created.punchCode,
        category: created.category,
        status: created.status,
      },
    });

    return created;
  });
}

export async function updatePunchRecord(
  projectId: string,
  punchId: string,
  actorId: string,
  input: PunchInput
) {
  const code = input.punchCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(punchItems)
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(punchItems)
      .set({
        punchCode: code,
        area: input.area.trim(),
        referenceCode: input.referenceCode.trim(),
        category: input.category,
        priority: input.priority,
        description: input.description.trim(),
        picName: input.picName.trim(),
        dueDate: input.dueDate.trim(),
        correctiveAction: input.correctiveAction?.trim() || null,
        assigneeUserId: input.assigneeUserId || null,
        status: input.status,
        updatedAt: new Date(),
      })
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Punch item tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "punch.updated",
      entityType: "punch_item",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: { punchCode: updated.punchCode, status: updated.status },
    });

    return updated;
  });
}

export async function updatePunchStatusRecord(
  projectId: string,
  punchId: string,
  actorId: string,
  status: PunchStatus
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(punchItems)
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(punchItems)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Punch item tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "punch.status_changed",
      entityType: "punch_item",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: { punchCode: updated.punchCode, status },
    });

    return updated;
  });
}

export async function deletePunchRecord(projectId: string, punchId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [deleted] = await tx
      .delete(punchItems)
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .returning();

    if (!deleted) throw new Error("Punch item tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "punch.deleted",
      entityType: "punch_item",
      entityId: deleted.id,
      before: deleted,
      metadata: { punchCode: deleted.punchCode },
    });

    return deleted;
  });
}
