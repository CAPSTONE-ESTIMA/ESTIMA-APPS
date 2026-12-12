import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  createWbsNodeRecord,
  createWorkItemRecord,
  deleteWbsNodeRecord,
  deleteWorkItemRecord,
  listWbsNodesByProject,
  listWorkItemsByProject,
  updateWbsNodeRecord,
  updateWorkItemRecord,
} from "@/server/repositories/wbs.repository";
import {
  wbsNodeInputSchema,
  workItemInputSchema,
  type WbsNodeInput,
  type WbsNodeRecord,
  type WorkItemInput,
  type WorkItemRecord,
} from "@/features/wbs/schema";

const WBS_WRITE_ROLES = ["manager", "project_control", "planner"] as const;

export async function listProjectWbsNodes(projectId: string): Promise<WbsNodeRecord[]> {
  await requireProjectAccess(projectId);
  const rows = await listWbsNodesByProject(projectId);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    parentId: row.parentId,
    code: row.code,
    name: row.name,
    nodeType: row.nodeType,
    discipline: row.discipline,
    sortOrder: row.sortOrder,
    childCount: row.childCount,
    workItemCount: row.workItemCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createWbsNode(projectId: string, rawInput: WbsNodeInput) {
  const { session } = await requireProjectAccess(projectId, [...WBS_WRITE_ROLES]);
  const parsed = wbsNodeInputSchema.parse(rawInput);
  return createWbsNodeRecord(projectId, session.user.id, parsed);
}

export async function updateWbsNode(projectId: string, nodeId: string, rawInput: WbsNodeInput) {
  const { session } = await requireProjectAccess(projectId, [...WBS_WRITE_ROLES]);
  const parsed = wbsNodeInputSchema.parse(rawInput);
  return updateWbsNodeRecord(projectId, nodeId, session.user.id, parsed);
}

export async function deleteWbsNode(projectId: string, nodeId: string) {
  const { session } = await requireProjectAccess(projectId, [...WBS_WRITE_ROLES]);
  return deleteWbsNodeRecord(projectId, nodeId, session.user.id);
}

export async function listProjectWorkItems(projectId: string): Promise<WorkItemRecord[]> {
  await requireProjectAccess(projectId);
  const rows = await listWorkItemsByProject(projectId);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    wbsNodeId: row.wbsNodeId,
    wbsCode: row.wbsCode,
    wbsName: row.wbsName,
    itemCode: row.itemCode,
    equipmentOrTag: row.equipmentOrTag,
    description: row.description,
    discipline: row.discipline,
    uom: row.uom,
    contractQty: row.contractQty,
    weightFactor: row.weightFactor,
    plannedQtyToDate: row.plannedQtyToDate,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createWorkItem(projectId: string, rawInput: WorkItemInput) {
  const { session } = await requireProjectAccess(projectId, [...WBS_WRITE_ROLES]);
  const parsed = workItemInputSchema.parse(rawInput);
  return createWorkItemRecord(projectId, session.user.id, parsed);
}

export async function updateWorkItem(projectId: string, itemId: string, rawInput: WorkItemInput) {
  const { session } = await requireProjectAccess(projectId, [...WBS_WRITE_ROLES]);
  const parsed = workItemInputSchema.parse(rawInput);
  return updateWorkItemRecord(projectId, itemId, session.user.id, parsed);
}

export async function deleteWorkItem(projectId: string, itemId: string) {
  const { session } = await requireProjectAccess(projectId, [...WBS_WRITE_ROLES]);
  return deleteWorkItemRecord(projectId, itemId, session.user.id);
}
