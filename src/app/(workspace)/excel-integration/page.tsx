import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { getModuleDenial } from "@/server/auth/module-access";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { findProjectByIdForUser } from "@/server/repositories/project.repository";
import { normalizeProjectConfig } from "@/features/project/schema";
import {
  listProjectExcelBatches,
  listProjectExcelProfiles,
} from "@/server/services/excel.service";
import { listProjectWorkItems } from "@/server/services/wbs.service";
import { listProjectProgressEntries } from "@/server/services/progress.service";
import type { ExcelWorkItemBaseline } from "@/features/excel/schema";
import { ExcelProfilesView } from "@/features/excel/excel-profiles-view";

export const metadata: Metadata = {
  title: "Excel Integration",
};

export default async function ExcelIntegrationPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const denial = await getModuleDenial("excel-integration", activeProject);
  if (denial) return <ModuleAccessDenied slug="excel-integration" projectCode={activeProject?.code ?? ""} reason={denial} />;

  const [profiles, batches, projectRow, workItems, progressEntries] = activeProject
    ? await Promise.all([
        listProjectExcelProfiles(activeProject.id),
        listProjectExcelBatches(activeProject.id),
        findProjectByIdForUser(activeProject.id, session.user.id),
        listProjectWorkItems(activeProject.id),
        listProjectProgressEntries(activeProject.id),
      ])
    : [[], [], null, [], []];

  const projectConfig = projectRow ? normalizeProjectConfig(projectRow.configuration) : null;

  // Aggregate existing approved and pending quantities per Work Item for cumulative overrun validation (SCRUM-73)
  const approvedByItem = new Map<string, number>();
  const pendingByItem = new Map<string, number>();
  for (const entry of progressEntries) {
    if (entry.status === "approved") {
      approvedByItem.set(
        entry.workItemId,
        (approvedByItem.get(entry.workItemId) ?? 0) + entry.qtyThisPeriod
      );
    } else if (entry.status === "submitted" || entry.status === "draft") {
      pendingByItem.set(
        entry.workItemId,
        (pendingByItem.get(entry.workItemId) ?? 0) + entry.qtyThisPeriod
      );
    }
  }

  const workItemBaselines: ExcelWorkItemBaseline[] = workItems.map((item) => ({
    id: item.id,
    itemCode: item.itemCode,
    description: item.description,
    uom: item.uom,
    contractQty: item.contractQty,
    status: item.status,
    existingApprovedQty: Number((approvedByItem.get(item.id) ?? 0).toFixed(2)),
    existingPendingQty: Number((pendingByItem.get(item.id) ?? 0).toFixed(2)),
  }));

  return (
    <ExcelProfilesView
      activeProject={activeProject}
      projectConfig={projectConfig}
      profiles={profiles}
      batches={batches}
      workItems={workItemBaselines}
    />
  );
}
