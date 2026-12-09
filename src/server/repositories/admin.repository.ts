import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "@/server/db";
import { account, projectMembers, session, user } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type {
  CreateUserInput,
  ProjectRole,
  UpdateUserInput,
} from "@/features/administration/schema";

export async function listAllUsersRecord() {
  return getDb()
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      systemRole: user.systemRole,
      isActive: user.isActive,
      createdAt: user.createdAt,
    })
    .from(user)
    .orderBy(desc(user.createdAt));
}

export async function listProjectMembersRecord(projectId: string) {
  return getDb()
    .select({
      projectId: projectMembers.projectId,
      userId: projectMembers.userId,
      role: projectMembers.role,
      userName: user.name,
      userEmail: user.email,
    })
    .from(projectMembers)
    .innerJoin(user, eq(projectMembers.userId, user.id))
    .where(eq(projectMembers.projectId, projectId));
}

export async function createUserWithCredentialRecord(actorId: string, input: CreateUserInput) {
  const passwordHash = await hashPassword(input.password);
  const newUserId = randomUUID();

  return getDb().transaction(async (tx) => {
    const [created] = await tx
      .insert(user)
      .values({
        id: newUserId,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        emailVerified: false,
        systemRole: input.systemRole,
        isActive: true,
      })
      .returning();

    await tx.insert(account).values({
      id: randomUUID(),
      accountId: newUserId,
      providerId: "credential",
      userId: newUserId,
      password: passwordHash,
    });

    await writeAuditEvent(tx, {
      actorId,
      action: "user.created",
      entityType: "user",
      entityId: newUserId,
      summary: `Membuat akun staff ${created.name} (${created.email}) sebagai ${created.systemRole}`,
      after: {
        name: created.name,
        email: created.email,
        systemRole: created.systemRole,
        isActive: created.isActive,
      },
    });

    return created;
  });
}

export async function updateStaffUserRecord(actorId: string, input: UpdateUserInput) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        systemRole: user.systemRole,
      })
      .from(user)
      .where(eq(user.id, input.userId))
      .limit(1);

    if (!existing) throw new Error("Akun pengguna tidak ditemukan.");

    const [updated] = await tx
      .update(user)
      .set({
        name: input.name.trim(),
        systemRole: input.systemRole,
        updatedAt: new Date(),
      })
      .where(eq(user.id, input.userId))
      .returning();

    await writeAuditEvent(tx, {
      actorId,
      action: "user.updated",
      entityType: "user",
      entityId: updated.id,
      before: {
        name: existing.name,
        systemRole: existing.systemRole,
      },
      after: {
        name: updated.name,
        systemRole: updated.systemRole,
      },
    });

    return updated;
  });
}

export async function setStaffUserActiveRecord(
  actorId: string,
  userId: string,
  isActive: boolean
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!existing) throw new Error("Akun pengguna tidak ditemukan.");

    const [updated] = await tx
      .update(user)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning();

    if (!isActive) {
      await tx.delete(session).where(eq(session.userId, userId));
    }

    await writeAuditEvent(tx, {
      actorId,
      action: isActive ? "user.activated" : "user.deactivated",
      entityType: "user",
      entityId: updated.id,
      summary: isActive
        ? `Mengaktifkan kembali akun ${existing.name} (${existing.email})`
        : `Menonaktifkan akun ${existing.name} (${existing.email}) & mengakhiri sesi aktif`,
      before: { isActive: existing.isActive },
      after: { isActive: updated.isActive },
    });

    return updated;
  });
}

export async function upsertProjectMemberRecord(
  actorId: string,
  projectId: string,
  userId: string,
  role: ProjectRole
) {
  return getDb().transaction(async (tx) => {
    const [targetUser] = await tx
      .select({ isActive: user.isActive })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!targetUser || !targetUser.isActive) {
      throw new Error("Akun calon anggota tidak aktif atau tidak ditemukan (UC-03 E-2).");
    }

    const [existing] = await tx
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .limit(1);

    await tx
      .insert(projectMembers)
      .values({ projectId, userId, role })
      .onConflictDoUpdate({
        target: [projectMembers.projectId, projectMembers.userId],
        set: { role },
      });

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: existing ? "project_member.role_updated" : "project_member.assigned",
      entityType: "project_member",
      entityId: `${projectId}:${userId}`,
      summary: existing
        ? `Role anggota diubah: ${existing.role} → ${role}`
        : `Menambahkan anggota proyek dengan role ${role}`,
      before: existing ? { userId, role: existing.role } : null,
      after: { userId, role },
    });
  });
}

export async function removeProjectMemberRecord(
  actorId: string,
  projectId: string,
  userId: string
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .limit(1);

    await tx
      .delete(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "project_member.removed",
      entityType: "project_member",
      entityId: `${projectId}:${userId}`,
      summary: `Mencabut akses anggota (sebelumnya ${existing?.role ?? "member"})`,
      before: { userId, role: existing?.role ?? null },
      after: null,
    });
  });
}
