import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listProjectMaterialTransactions, listProjectMaterials } from "@/server/services/material.service";
import { listWorkItemOptions } from "@/server/services/wbs.service";
import { MaterialsView } from "@/features/materials/materials-view";

export const metadata: Metadata = {
  title: "Materials",
};

export default async function MaterialsPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("materials", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="materials" projectCode={activeProject.code} />;
  }

  const [items, transactions, workItems] = activeProject
    ? await Promise.all([
        listProjectMaterials(activeProject.id),
        listProjectMaterialTransactions(activeProject.id),
        listWorkItemOptions(activeProject.id),
      ])
    : [[], [], []];

  return (
    <MaterialsView
      activeProject={activeProject}
      items={items}
      transactions={transactions}
      workItems={workItems}
      currentUserId={session.user.id}
    />
  );
}
