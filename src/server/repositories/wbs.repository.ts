import "server-only";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { insulationWorks, scaffolds, wbsNodes, workItems } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { ParsedWbsNodeInput, ParsedWorkItemInput } from "@/features/wbs/schema";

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

export async function listWorkItemsByProject(projectId: string) {
  return getDb()
    .select({
      id: workItems.id,
      projectId: workItems.projectId,
      wbsNodeId: workItems.wbsNodeId,
      wbsCode: wbsNodes.code,
      wbsName: wbsNodes.name,
      itemCode: workItems.itemCode,
      equipmentOrTag: workItems.equipmentOrTag,
      description: workItems.description,
      discipline: workItems.discipline,
      uom: workItems.uom,
      contractQty: workItems.contractQty,
      weightFactor: workItems.weightFactor,
      plannedQtyToDate: workItems.plannedQtyToDate,
      status: workItems.status,
      createdAt: workItems.createdAt,
      updatedAt: workItems.updatedAt,
    })
    .from(workItems)
    .innerJoin(wbsNodes, eq(workItems.wbsNodeId, wbsNodes.id))
    .where(eq(workItems.projectId, projectId))
    .orderBy(asc(wbsNodes.code), asc(workItems.itemCode));
}

export async function createWorkItemRecord(
  projectId: string,
  actorId: string,
  input: ParsedWorkItemInput
) {
  return getDb().transaction(async (tx) => {
    const [wbsNode] = await tx
      .select({ id: wbsNodes.id, code: wbsNodes.code })
      .from(wbsNodes)
      .where(and(eq(wbsNodes.id, input.wbsNodeId), eq(wbsNodes.projectId, projectId)))
      .limit(1);

    if (!wbsNode) {
      throw new Error(
        "Validasi gagal: node WBS tidak ditemukan atau berasal dari proyek yang berbeda."
      );
    }

    const [created] = await tx
      .insert(workItems)
      .values({
        projectId,
        wbsNodeId: input.wbsNodeId,
        itemCode: input.itemCode,
        equipmentOrTag: input.equipmentOrTag,
        description: input.description,
        discipline: input.discipline,
        uom: input.uom,
        contractQty: input.contractQty,
        weightFactor: input.weightFactor,
        plannedQtyToDate: input.plannedQtyToDate,
        status: input.status,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "work_item.created",
      entityType: "work_item",
      entityId: created.id,
      summary: `Menambahkan Work Item [${created.itemCode}] pada WBS [${wbsNode.code}] (Contract Qty: ${created.contractQty} ${created.uom})`,
      after: {
        wbsNodeId: created.wbsNodeId,
        wbsCode: wbsNode.code,
        itemCode: created.itemCode,
        equipmentOrTag: created.equipmentOrTag,
        description: created.description,
        discipline: created.discipline,
        uom: created.uom,
        contractQty: created.contractQty,
        weightFactor: created.weightFactor,
        plannedQtyToDate: created.plannedQtyToDate,
        status: created.status,
      },
    });

    return created;
  });
}

export async function updateWorkItemRecord(
  projectId: string,
  itemId: string,
  actorId: string,
  input: ParsedWorkItemInput
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(workItems)
      .where(and(eq(workItems.id, itemId), eq(workItems.projectId, projectId)))
      .limit(1);

    if (!existing) {
      throw new Error("Work Item tidak ditemukan pada proyek ini.");
    }

    const [wbsNode] = await tx
      .select({ id: wbsNodes.id, code: wbsNodes.code })
      .from(wbsNodes)
      .where(and(eq(wbsNodes.id, input.wbsNodeId), eq(wbsNodes.projectId, projectId)))
      .limit(1);

    if (!wbsNode) {
      throw new Error(
        "Validasi gagal: node WBS tidak ditemukan atau berasal dari proyek yang berbeda."
      );
    }

    const [updated] = await tx
      .update(workItems)
      .set({
        wbsNodeId: input.wbsNodeId,
        itemCode: input.itemCode,
        equipmentOrTag: input.equipmentOrTag,
        description: input.description,
        discipline: input.discipline,
        uom: input.uom,
        contractQty: input.contractQty,
        weightFactor: input.weightFactor,
        plannedQtyToDate: input.plannedQtyToDate,
        status: input.status,
        updatedAt: new Date(),
      })
      .where(and(eq(workItems.id, itemId), eq(workItems.projectId, projectId)))
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "work_item.updated",
      entityType: "work_item",
      entityId: updated.id,
      before: {
        wbsNodeId: existing.wbsNodeId,
        itemCode: existing.itemCode,
        equipmentOrTag: existing.equipmentOrTag,
        description: existing.description,
        discipline: existing.discipline,
        uom: existing.uom,
        contractQty: existing.contractQty,
        weightFactor: existing.weightFactor,
        plannedQtyToDate: existing.plannedQtyToDate,
        status: existing.status,
      },
      after: {
        wbsNodeId: updated.wbsNodeId,
        itemCode: updated.itemCode,
        equipmentOrTag: updated.equipmentOrTag,
        description: updated.description,
        discipline: updated.discipline,
        uom: updated.uom,
        contractQty: updated.contractQty,
        weightFactor: updated.weightFactor,
        plannedQtyToDate: updated.plannedQtyToDate,
        status: updated.status,
      },
    });

    return updated;
  });
}

export async function deleteWorkItemRecord(projectId: string, itemId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(workItems)
      .where(and(eq(workItems.id, itemId), eq(workItems.projectId, projectId)))
      .limit(1);

    if (!existing) {
      throw new Error("Work Item tidak ditemukan pada proyek ini.");
    }

    await tx
      .delete(workItems)
      .where(and(eq(workItems.id, itemId), eq(workItems.projectId, projectId)));

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "work_item.deleted",
      entityType: "work_item",
      entityId: existing.id,
      summary: `Menghapus Work Item [${existing.itemCode}] ${existing.description}`,
      before: {
        wbsNodeId: existing.wbsNodeId,
        itemCode: existing.itemCode,
        equipmentOrTag: existing.equipmentOrTag,
        description: existing.description,
        discipline: existing.discipline,
        uom: existing.uom,
        contractQty: existing.contractQty,
        weightFactor: existing.weightFactor,
        plannedQtyToDate: existing.plannedQtyToDate,
        status: existing.status,
      },
    });

    return existing;
  });
}

type WorkItemLookupExecutor = Pick<ReturnType<typeof getDb>, "select">;

/**
 * Resolves an optional Work Item link for field modules (SCRUM-58). Returns null when no link
 * is requested and throws when the id does not belong to the same project.
 */
export async function resolveWorkItemLink(
  executor: WorkItemLookupExecutor,
  projectId: string,
  workItemId: string | null | undefined
) {
  const id = workItemId?.trim();
  if (!id) return null;
  const [found] = await executor
    .select({ id: workItems.id, itemCode: workItems.itemCode })
    .from(workItems)
    .where(and(eq(workItems.id, id), eq(workItems.projectId, projectId)))
    .limit(1);
  if (!found) {
    throw new Error("Validasi gagal: Work Item tidak ditemukan atau berasal dari proyek yang berbeda.");
  }
  return found;
}

/** Scaffold units and insulation items that are linked to a Work Item in this project. */
export async function listFieldLinksByProject(projectId: string) {
  const db = getDb();
  const [scaffoldRows, insulationRows] = await Promise.all([
    db
      .select({
        id: scaffolds.id,
        workItemId: scaffolds.workItemId,
        code: scaffolds.scaffoldCode,
        area: scaffolds.area,
        location: scaffolds.location,
        status: scaffolds.status,
        tagStatus: scaffolds.tagStatus,
      })
      .from(scaffolds)
      .where(and(eq(scaffolds.projectId, projectId), isNotNull(scaffolds.workItemId)))
      .orderBy(asc(scaffolds.scaffoldCode)),
    db
      .select({
        id: insulationWorks.id,
        workItemId: insulationWorks.workItemId,
        code: insulationWorks.workCode,
        equipmentOrLine: insulationWorks.equipmentOrLine,
        status: insulationWorks.status,
        progressPercent: insulationWorks.progressPercent,
      })
      .from(insulationWorks)
      .where(and(eq(insulationWorks.projectId, projectId), isNotNull(insulationWorks.workItemId)))
      .orderBy(asc(insulationWorks.workCode)),
  ]);
  return { scaffoldRows, insulationRows };
}
