import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listProjectQaInspections } from "@/server/services/quality.service";
import { listProjectScaffoldTags } from "@/server/services/scaffolding.service";
import { QualityView } from "@/features/quality/quality-view";

export const metadata: Metadata = {
  title: "QA/QC",
};

export default async function QualityPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("quality", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="quality" projectCode={activeProject.code} />;
  }

  const [records, scaffoldTags] = activeProject
    ? await Promise.all([listProjectQaInspections(activeProject.id), listProjectScaffoldTags(activeProject.id)])
    : [[], {}];

  return (
    <QualityView
      activeProject={activeProject}
      records={records}
      currentUserName={session.user.name}
      scaffoldTags={scaffoldTags}
    />
  );
}
