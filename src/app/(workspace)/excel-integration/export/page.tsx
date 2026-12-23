import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listAuditTrail } from "@/server/services/audit.service";
import { listProjectWorkItems } from "@/server/services/wbs.service";
import { canExportProgressReport } from "@/server/services/progress-report.service";
import { ExcelExportView } from "@/features/excel-export/excel-export-view";

export const metadata: Metadata = {
  title: "Export Excel",
};

export default async function ExcelExportPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("excel-integration", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="excel-integration" projectCode={activeProject.code} />;
  }
  const canExport = canExportProgressReport(
    activeProject?.role,
    (session.user as { systemRole?: string }).systemRole
  );

  const [workItems, history] =
    activeProject && canExport
      ? await Promise.all([
          listProjectWorkItems(activeProject.id),
          listAuditTrail({ projectId: activeProject.id, entityType: "report", limit: 5 }),
        ])
      : [[], []];

  return (
    <ExcelExportView
      activeProject={activeProject}
      canExport={canExport}
      workItemCount={workItems.length}
      history={history.map((log) => ({
        id: log.id,
        summary: log.summary,
        actorName: log.actorName ?? "Sistem",
        createdAt: log.createdAt,
      }))}
    />
  );
}
