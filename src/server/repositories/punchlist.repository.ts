import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/server/db";
import { projectMembers, punchItems, user } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { PunchInput, PunchStatus } from "@/features/punchlist/schema";
import { isManualStatusChangeAllowed, type PunchVerificationOutcome } from "@/lib/punch-rules";

const assignee = alias(user, "assignee");
const reworkBy = alias(user, "rework_by");
const closer = alias(user, "closer");

export async function listPunchByProject(projectId: string) {
  const rows = await getDb()
    .select({
      item: punchItems,
      assigneeName: assignee.name,
      reworkSubmittedByName: reworkBy.name,
      closedByName: closer.name,
    })
    .from(punchItems)
    .leftJoin(assignee, eq(assignee.id, punchItems.assigneeUserId))
    .leftJoin(reworkBy, eq(reworkBy.id, punchItems.reworkSubmittedBy))
    .leftJoin(closer, eq(closer.id, punchItems.closedBy))
    .where(eq(punchItems.projectId, projectId))
    .orderBy(asc(punchItems.dueDate), desc(punchItems.createdAt));
  return rows.map((r) => ({
    ...r.item,
    assigneeName: r.assigneeName,
    reworkSubmittedByName: r.reworkSubmittedByName,
    closedByName: r.closedByName,
  }));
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
    if (!existing) throw new Error("Punch item tidak ditemukan.");
    const guard = isManualStatusChangeAllowed(existing.status, input.status);
    if (!guard.ok) throw new Error(guard.reason);
    const reopened = existing.status === "closed" && input.status !== "closed";

    const [updated] = await tx
      .update(punchItems)
      .set({
        ...(reopened ? { closedAt: null, closedBy: null } : {}),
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
    if (!existing) throw new Error("Punch item tidak ditemukan.");
    const guard = isManualStatusChangeAllowed(existing.status, status);
    if (!guard.ok) throw new Error(guard.reason);
    const reopened = existing.status === "closed" && status !== "closed";

    const [updated] = await tx
      .update(punchItems)
      .set({ status, ...(reopened ? { closedAt: null, closedBy: null } : {}), updatedAt: new Date() })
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

/** Inspector: close (catat tanggal & inspector) atau kembalikan ke rework (SCRUM-63). */
export async function verifyPunchRecord(
  projectId: string,
  punchId: string,
  actorId: string,
  outcome: PunchVerificationOutcome,
  notes: string,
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
      .set(
        outcome === "close"
          ? { status: "closed", closedAt: now, closedBy: actorId, verificationNotes: notes || null, updatedAt: now }
          : { status: "rework", closedAt: null, closedBy: null, verificationNotes: notes, updatedAt: now }
      )
      .where(and(eq(punchItems.id, punchId), eq(punchItems.projectId, projectId)))
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: outcome === "close" ? "punch.closed" : "punch.returned_to_rework",
      entityType: "punch_item",
      entityId: updated.id,
      before: existing,
      after: updated,
      fields: ["status", "verificationNotes", "closedAt", "closedBy"],
      summary:
        outcome === "close"
          ? `Punch ${updated.punchCode} diverifikasi & closed`
          : `Punch ${updated.punchCode} dikembalikan ke rework: ${notes}`,
      metadata: {
        punchCode: updated.punchCode,
        outcome,
        fromStatus: existing.status,
        closedAt: updated.closedAt?.toISOString() ?? null,
      },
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
