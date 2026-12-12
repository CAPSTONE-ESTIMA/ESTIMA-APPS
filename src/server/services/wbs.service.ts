import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  createWbsNodeRecord,
  deleteWbsNodeRecord,
  listWbsNodesByProject,
  updateWbsNodeRecord,
} from "@/server/repositories/wbs.repository";
import {
  wbsNodeInputSchema,
  type WbsNodeInput,
  type WbsNodeRecord,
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
