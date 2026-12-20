import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { manpowerRecords, manpowerTimesheets } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type {
  ManpowerInput,
  ManpowerStatus,
  ParsedManpowerTimesheetInput,
} from "@/features/manpower/schema";

export async function listManpowerByProject(projectId: string) {
  return getDb()
    .select()
    .from(manpowerRecords)
    .where(eq(manpowerRecords.projectId, projectId))
    .orderBy(desc(manpowerRecords.updatedAt), desc(manpowerRecords.createdAt));
}

export async function createManpowerRecord(
  projectId: string,
  actorId: string,
  input: ManpowerInput
) {
  const code = input.employeeCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [created] = await tx
      .insert(manpowerRecords)
      .values({
        projectId,
        employeeCode: code,
        fullName: input.fullName.trim(),
        position: input.position.trim(),
        trade: input.trade,
        crew: input.crew.trim(),
        certification: input.certification?.trim() || null,
        certExpiry: input.certExpiry?.trim() || null,
        mobilizationDate: input.mobilizationDate?.trim() || null,
        regularHoursTotal: input.regularHoursTotal,
        overtimeHoursTotal: input.overtimeHoursTotal,
        status: input.status,
        notes: input.notes?.trim() || null,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "manpower.created",
      entityType: "manpower",
      entityId: created.id,
      after: created,
      metadata: { employeeCode: created.employeeCode, fullName: created.fullName },
    });

    return created;
  });
}

export async function updateManpowerRecord(
  projectId: string,
  recordId: string,
  actorId: string,
  input: ManpowerInput
) {
  const code = input.employeeCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(manpowerRecords)
      .where(and(eq(manpowerRecords.id, recordId), eq(manpowerRecords.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(manpowerRecords)
      .set({
        employeeCode: code,
        fullName: input.fullName.trim(),
        position: input.position.trim(),
        trade: input.trade,
        crew: input.crew.trim(),
        certification: input.certification?.trim() || null,
        certExpiry: input.certExpiry?.trim() || null,
        mobilizationDate: input.mobilizationDate?.trim() || null,
        regularHoursTotal: input.regularHoursTotal,
        overtimeHoursTotal: input.overtimeHoursTotal,
        status: input.status,
        notes: input.notes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(and(eq(manpowerRecords.id, recordId), eq(manpowerRecords.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Data personel tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "manpower.updated",
      entityType: "manpower",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: { employeeCode: updated.employeeCode, status: updated.status },
    });

    return updated;
  });
}

export async function updateManpowerStatusRecord(
  projectId: string,
  recordId: string,
  actorId: string,
  status: ManpowerStatus
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(manpowerRecords)
      .where(and(eq(manpowerRecords.id, recordId), eq(manpowerRecords.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(manpowerRecords)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(manpowerRecords.id, recordId), eq(manpowerRecords.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Data personel tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "manpower.status_changed",
      entityType: "manpower",
      entityId: updated.id,
      before: existing,
      after: updated,
      metadata: { employeeCode: updated.employeeCode, status },
    });

    return updated;
  });
}

export async function deleteManpowerRecord(projectId: string, recordId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [deleted] = await tx
      .delete(manpowerRecords)
      .where(and(eq(manpowerRecords.id, recordId), eq(manpowerRecords.projectId, projectId)))
      .returning();

    if (!deleted) throw new Error("Data personel tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "manpower.deleted",
      entityType: "manpower",
      entityId: deleted.id,
      before: deleted,
      metadata: { employeeCode: deleted.employeeCode },
    });

    return deleted;
  });
}

function roundHours(val: number): number {
  return Math.max(0, Number(val.toFixed(2)));
}

export async function listManpowerTimesheetsByProject(projectId: string) {
  return getDb()
    .select({
      id: manpowerTimesheets.id,
      projectId: manpowerTimesheets.projectId,
      manpowerId: manpowerTimesheets.manpowerId,
      employeeCode: manpowerRecords.employeeCode,
      fullName: manpowerRecords.fullName,
      crew: manpowerRecords.crew,
      trade: manpowerRecords.trade,
      workDate: manpowerTimesheets.workDate,
      regularHours: manpowerTimesheets.regularHours,
      overtimeHours: manpowerTimesheets.overtimeHours,
      notes: manpowerTimesheets.notes,
      createdAt: manpowerTimesheets.createdAt,
      updatedAt: manpowerTimesheets.updatedAt,
    })
    .from(manpowerTimesheets)
    .innerJoin(manpowerRecords, eq(manpowerTimesheets.manpowerId, manpowerRecords.id))
    .where(eq(manpowerTimesheets.projectId, projectId))
    .orderBy(desc(manpowerTimesheets.workDate), desc(manpowerTimesheets.updatedAt));
}

export async function upsertManpowerTimesheetRecord(
  projectId: string,
  actorId: string,
  input: ParsedManpowerTimesheetInput
) {
  return getDb().transaction(async (tx) => {
    const [person] = await tx
      .select()
      .from(manpowerRecords)
      .where(and(eq(manpowerRecords.id, input.manpowerId), eq(manpowerRecords.projectId, projectId)))
      .limit(1)
      .for("update");

    if (!person) {
      throw new Error("Personel tidak ditemukan pada proyek aktif.");
    }

    const [existing] = await tx
      .select()
      .from(manpowerTimesheets)
      .where(
        and(
          eq(manpowerTimesheets.projectId, projectId),
          eq(manpowerTimesheets.manpowerId, input.manpowerId),
          eq(manpowerTimesheets.workDate, input.workDate)
        )
      )
      .limit(1)
      .for("update");

    if (existing) {
      const deltaReg = input.regularHours - existing.regularHours;
      const deltaOt = input.overtimeHours - existing.overtimeHours;

      const [updated] = await tx
        .update(manpowerTimesheets)
        .set({
          regularHours: input.regularHours,
          overtimeHours: input.overtimeHours,
          notes: input.notes,
          updatedAt: new Date(),
        })
        .where(eq(manpowerTimesheets.id, existing.id))
        .returning();

      await tx
        .update(manpowerRecords)
        .set({
          regularHoursTotal: roundHours(person.regularHoursTotal + deltaReg),
          overtimeHoursTotal: roundHours(person.overtimeHoursTotal + deltaOt),
          updatedAt: new Date(),
        })
        .where(eq(manpowerRecords.id, person.id));

      await writeAuditEvent(tx, {
        projectId,
        actorId,
        action: "manpower_timesheet.updated",
        entityType: "manpower_timesheet",
        entityId: updated.id,
        summary: `Memperbarui timesheet [${person.employeeCode}] ${person.fullName} tgl ${updated.workDate} (Reg: ${updated.regularHours}h, OT: ${updated.overtimeHours}h)`,
        before: {
          workDate: existing.workDate,
          regularHours: existing.regularHours,
          overtimeHours: existing.overtimeHours,
          notes: existing.notes,
        },
        after: {
          workDate: updated.workDate,
          regularHours: updated.regularHours,
          overtimeHours: updated.overtimeHours,
          notes: updated.notes,
        },
        metadata: { employeeCode: person.employeeCode, crew: person.crew },
      });

      return { record: updated, mode: "updated" as const };
    }

    const [created] = await tx
      .insert(manpowerTimesheets)
      .values({
        projectId,
        manpowerId: input.manpowerId,
        workDate: input.workDate,
        regularHours: input.regularHours,
        overtimeHours: input.overtimeHours,
        notes: input.notes,
        createdBy: actorId,
      })
      .returning();

    await tx
      .update(manpowerRecords)
      .set({
        regularHoursTotal: roundHours(person.regularHoursTotal + input.regularHours),
        overtimeHoursTotal: roundHours(person.overtimeHoursTotal + input.overtimeHours),
        updatedAt: new Date(),
      })
      .where(eq(manpowerRecords.id, person.id));

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "manpower_timesheet.recorded",
      entityType: "manpower_timesheet",
      entityId: created.id,
      summary: `Mencatat timesheet [${person.employeeCode}] ${person.fullName} tgl ${created.workDate} (Reg: ${created.regularHours}h, OT: ${created.overtimeHours}h)`,
      after: {
        manpowerId: created.manpowerId,
        employeeCode: person.employeeCode,
        crew: person.crew,
        workDate: created.workDate,
        regularHours: created.regularHours,
        overtimeHours: created.overtimeHours,
        notes: created.notes,
      },
    });

    return { record: created, mode: "created" as const };
  });
}

export async function deleteManpowerTimesheetRecord(
  projectId: string,
  timesheetId: string,
  actorId: string
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(manpowerTimesheets)
      .where(
        and(eq(manpowerTimesheets.id, timesheetId), eq(manpowerTimesheets.projectId, projectId))
      )
      .limit(1)
      .for("update");

    if (!existing) {
      throw new Error("Entri timesheet tidak ditemukan.");
    }

    const [person] = await tx
      .select()
      .from(manpowerRecords)
      .where(eq(manpowerRecords.id, existing.manpowerId))
      .limit(1)
      .for("update");

    await tx
      .delete(manpowerTimesheets)
      .where(
        and(eq(manpowerTimesheets.id, timesheetId), eq(manpowerTimesheets.projectId, projectId))
      );

    if (person) {
      await tx
        .update(manpowerRecords)
        .set({
          regularHoursTotal: roundHours(person.regularHoursTotal - existing.regularHours),
          overtimeHoursTotal: roundHours(person.overtimeHoursTotal - existing.overtimeHours),
          updatedAt: new Date(),
        })
        .where(eq(manpowerRecords.id, person.id));
    }

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "manpower_timesheet.deleted",
      entityType: "manpower_timesheet",
      entityId: existing.id,
      summary: `Menghapus timesheet tgl ${existing.workDate} (Reg: ${existing.regularHours}h, OT: ${existing.overtimeHours}h)`,
      before: {
        manpowerId: existing.manpowerId,
        workDate: existing.workDate,
        regularHours: existing.regularHours,
        overtimeHours: existing.overtimeHours,
        notes: existing.notes,
      },
      metadata: person ? { employeeCode: person.employeeCode, crew: person.crew } : undefined,
    });

    return existing;
  });
}
