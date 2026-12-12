import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { wbsNodes, workItems } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { ParsedWbsNodeInput } from "@/features/wbs/schema";

export async function listWbsNodesByProject(projectId: string) {
  const db = getDb();
  const [nodes, childCounts, itemCounts] = await Promise.all([
    db
      .select()
      .from(wbsNodes)
      .where(eq(wbsNodes.projectId, projectId))
      .orderBy(asc(wbsNodes.sortOrder), asc(wbsNodes.code)),
    db
      .select({
        parentId: wbsNodes.parentId,
        count: sql<number>`count(*)::int`,
      })
      .from(wbsNodes)
      .where(eq(wbsNodes.projectId, projectId))
      .groupBy(wbsNodes.parentId),
    db
      .select({
        wbsNodeId: workItems.wbsNodeId,
        count: sql<number>`count(*)::int`,
      })
      .from(workItems)
      .where(eq(workItems.projectId, projectId))
      .groupBy(workItems.wbsNodeId),
  ]);

  const childMap = new Map<string, number>();
  for (const row of childCounts) {
    if (row.parentId) childMap.set(row.parentId, row.count);
  }

  const itemMap = new Map<string, number>();
  for (const row of itemCounts) {
    itemMap.set(row.wbsNodeId, row.count);
  }

  return nodes.map((node) => ({
    ...node,
    childCount: childMap.get(node.id) ?? 0,
    workItemCount: itemMap.get(node.id) ?? 0,
  }));
}

export async function createWbsNodeRecord(
  projectId: string,
  actorId: string,
  input: ParsedWbsNodeInput
) {
  return getDb().transaction(async (tx) => {
    if (input.parentId) {
      const [parent] = await tx
        .select({ id: wbsNodes.id, code: wbsNodes.code })
        .from(wbsNodes)
        .where(and(eq(wbsNodes.id, input.parentId), eq(wbsNodes.projectId, projectId)))
        .limit(1);

      if (!parent) {
        throw new Error(
          "Validasi gagal: node induk tidak ditemukan atau berasal dari proyek yang berbeda."
        );
      }
    }

    const [created] = await tx
      .insert(wbsNodes)
      .values({
        projectId,
        parentId: input.parentId,
        code: input.code,
        name: input.name,
        nodeType: input.nodeType,
        discipline: input.discipline,
        sortOrder: input.sortOrder,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "wbs_node.created",
      entityType: "wbs_node",
      entityId: created.id,
      summary: `Membuat node WBS [${created.code}] ${created.name} (${created.nodeType})`,
      after: {
        code: created.code,
        name: created.name,
        nodeType: created.nodeType,
        discipline: created.discipline,
        parentId: created.parentId,
        sortOrder: created.sortOrder,
      },
    });

    return created;
  });
}

export async function updateWbsNodeRecord(
  projectId: string,
  nodeId: string,
  actorId: string,
  input: ParsedWbsNodeInput
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(wbsNodes)
      .where(and(eq(wbsNodes.id, nodeId), eq(wbsNodes.projectId, projectId)))
      .limit(1);

    if (!existing) {
      throw new Error("Node WBS tidak ditemukan pada proyek ini.");
    }

    if (input.parentId) {
      if (input.parentId === nodeId) {
        throw new Error("Validasi gagal: node WBS tidak boleh menjadi induk bagi dirinya sendiri.");
      }

      const projectNodes = await tx
        .select({ id: wbsNodes.id, parentId: wbsNodes.parentId })
        .from(wbsNodes)
        .where(eq(wbsNodes.projectId, projectId));

      const nodeMap = new Map(projectNodes.map((n) => [n.id, n.parentId]));
      if (!nodeMap.has(input.parentId)) {
        throw new Error(
          "Validasi gagal: node induk tidak ditemukan atau berasal dari proyek yang berbeda."
        );
      }

      // Walk up from candidate parentId to root to prevent circular hierarchy
      let cursor: string | null | undefined = input.parentId;
      const visited = new Set<string>();
      while (cursor) {
        if (cursor === nodeId) {
          throw new Error(
            "Validasi gagal: node induk tidak boleh merupakan turunan (sub-node) dari node ini."
          );
        }
        if (visited.has(cursor)) break;
        visited.add(cursor);
        cursor = nodeMap.get(cursor);
      }
    }

    const [updated] = await tx
      .update(wbsNodes)
      .set({
        parentId: input.parentId,
        code: input.code,
        name: input.name,
        nodeType: input.nodeType,
        discipline: input.discipline,
        sortOrder: input.sortOrder,
        updatedAt: new Date(),
      })
      .where(and(eq(wbsNodes.id, nodeId), eq(wbsNodes.projectId, projectId)))
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "wbs_node.updated",
      entityType: "wbs_node",
      entityId: updated.id,
      before: {
        code: existing.code,
        name: existing.name,
        nodeType: existing.nodeType,
        discipline: existing.discipline,
        parentId: existing.parentId,
        sortOrder: existing.sortOrder,
      },
      after: {
        code: updated.code,
        name: updated.name,
        nodeType: updated.nodeType,
        discipline: updated.discipline,
        parentId: updated.parentId,
        sortOrder: updated.sortOrder,
      },
    });

    return updated;
  });
}

export async function deleteWbsNodeRecord(projectId: string, nodeId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(wbsNodes)
      .where(and(eq(wbsNodes.id, nodeId), eq(wbsNodes.projectId, projectId)))
      .limit(1);

    if (!existing) {
      throw new Error("Node WBS tidak ditemukan pada proyek ini.");
    }

    const [childRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(wbsNodes)
      .where(and(eq(wbsNodes.projectId, projectId), eq(wbsNodes.parentId, nodeId)));

    if ((childRow?.count ?? 0) > 0) {
      throw new Error(
        `Node WBS [${existing.code}] tidak dapat dihapus karena masih memiliki ${childRow.count} sub-node anak.`
      );
    }

    const [itemRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(workItems)
      .where(and(eq(workItems.projectId, projectId), eq(workItems.wbsNodeId, nodeId)));

    if ((itemRow?.count ?? 0) > 0) {
      throw new Error(
        `Node WBS [${existing.code}] tidak dapat dihapus karena masih memiliki ${itemRow.count} Work Item yang tertaut.`
      );
    }

    await tx
      .delete(wbsNodes)
      .where(and(eq(wbsNodes.id, nodeId), eq(wbsNodes.projectId, projectId)));

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "wbs_node.deleted",
      entityType: "wbs_node",
      entityId: existing.id,
      summary: `Menghapus node WBS [${existing.code}] ${existing.name}`,
      before: {
        code: existing.code,
        name: existing.name,
        nodeType: existing.nodeType,
        discipline: existing.discipline,
        parentId: existing.parentId,
        sortOrder: existing.sortOrder,
      },
    });

    return existing;
  });
}
