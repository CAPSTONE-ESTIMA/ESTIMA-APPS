import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { listProjectPunchAssignees, listProjectPunchItems } from "@/server/services/punchlist.service";
import { PunchlistView } from "@/features/punchlist/punchlist-view";

export const metadata: Metadata = {
  title: "Punch List",
};

export default async function PunchlistPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const [items, assignees] = activeProject
    ? await Promise.all([listProjectPunchItems(activeProject.id), listProjectPunchAssignees(activeProject.id)])
    : [[], []];

  return (
    <PunchlistView activeProject={activeProject} items={items} assignees={assignees} currentUserId={session.user.id} />
  );
}
