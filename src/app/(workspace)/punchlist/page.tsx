import type { Metadata } from "next";
import { ModuleAccessDenied } from "@/components/layout/module-access-denied";
import { getModuleDenial } from "@/server/auth/module-access";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listProjectPunchAssignees, listProjectPunchItems } from "@/server/services/punchlist.service";
import { listProjectScaffoldTags } from "@/server/services/scaffolding.service";
import { PunchlistView } from "@/features/punchlist/punchlist-view";

export const metadata: Metadata = {
  title: "Punch List",
};

export default async function PunchlistPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const denial = await getModuleDenial("punchlist", activeProject);
  if (denial) return <ModuleAccessDenied slug="punchlist" projectCode={activeProject?.code ?? ""} reason={denial} />;

  const [items, assignees, scaffoldTags] = activeProject
    ? await Promise.all([
        listProjectPunchItems(activeProject.id),
        listProjectPunchAssignees(activeProject.id),
        listProjectScaffoldTags(activeProject.id),
      ])
    : [[], [], {}];

  return (
    <PunchlistView
      activeProject={activeProject}
      items={items}
      assignees={assignees}
      currentUserId={session.user.id}
      scaffoldTags={scaffoldTags}
    />
  );
}
