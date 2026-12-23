import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { findProjectByIdForUser } from "@/server/repositories/project.repository";
import { normalizeProjectConfig } from "@/features/project/schema";
import { listProjectScaffolds } from "@/server/services/scaffolding.service";
import { listWorkItemOptions } from "@/server/services/wbs.service";
import { ScaffoldingView } from "@/features/scaffolding/scaffolding-view";

export const metadata: Metadata = {
  title: "Scaffolding",
};

export default async function ScaffoldingPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("scaffolding", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="scaffolding" projectCode={activeProject.code} />;
  }

  const [scaffolds, projectRow, workItems] = activeProject
    ? await Promise.all([
        listProjectScaffolds(activeProject.id),
        findProjectByIdForUser(activeProject.id, session.user.id),
        listWorkItemOptions(activeProject.id),
      ])
    : [[], null, []];

  const inspectionCycleDays = normalizeProjectConfig(
    projectRow?.configuration
  ).scaffoldInspectionCycleDays;

  return (
    <ScaffoldingView
      activeProject={activeProject}
      scaffolds={scaffolds}
      currentUserName={session.user.name}
      inspectionCycleDays={inspectionCycleDays}
      workItems={workItems}
    />
  );
}
