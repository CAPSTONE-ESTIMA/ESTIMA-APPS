import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { canAccessModule } from "@/config/modules";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listProjectPlanningActivities } from "@/server/services/planning.service";
import { listProjectWorkItems } from "@/server/services/wbs.service";
import {
  getProjectProgressRule,
  listProjectProgressEntries,
} from "@/server/services/progress.service";
import { PlanningView } from "@/features/planning/planning-view";
import { ProgressPanel } from "@/features/progress/progress-panel";

export const metadata: Metadata = {
  title: "Planning & Progress",
};

export default async function PlanningPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  if (activeProject && !canAccessModule("planning", (session.user as { systemRole?: string }).systemRole ?? "member", activeProject.role)) {
    return <ModuleAccessDenied slug="planning" projectCode={activeProject.code} />;
  }

  if (!activeProject) {
    return <PlanningView activeProject={null} activities={[]} />;
  }

  const [activities, workItems, entries, rule] = await Promise.all([
    listProjectPlanningActivities(activeProject.id),
    listProjectWorkItems(activeProject.id),
    listProjectProgressEntries(activeProject.id),
    getProjectProgressRule(activeProject.id),
  ]);

  return (
    <div className="space-y-8">
      <PlanningView activeProject={activeProject} activities={activities} />
      <ProgressPanel activeProject={activeProject} workItems={workItems} entries={entries} rule={rule} />
    </div>
  );
}
