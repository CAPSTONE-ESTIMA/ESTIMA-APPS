import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import {
  listProjectFieldLinks,
  listProjectWbsNodes,
  listProjectWorkItems,
} from "@/server/services/wbs.service";
import { WbsView } from "@/features/wbs/wbs-view";

export const metadata: Metadata = {
  title: "WBS & Work Items",
};

export default async function WbsPage() {
  await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const [nodes, workItems, fieldLinks] = activeProject
    ? await Promise.all([
        listProjectWbsNodes(activeProject.id),
        listProjectWorkItems(activeProject.id),
        listProjectFieldLinks(activeProject.id),
      ])
    : [[], [], []];

  return (
    <WbsView activeProject={activeProject} nodes={nodes} workItems={workItems} fieldLinks={fieldLinks} />
  );
}
