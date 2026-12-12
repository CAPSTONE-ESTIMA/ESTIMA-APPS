import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { ProjectsView } from "@/features/project/projects-view";

export const metadata: Metadata = {
  title: "Projects",
};

export default async function ProjectsPage() {
  const session = await requirePageSession();
  const projects = await listMyProjects();
  const activeProjectId = await getActiveProjectId(projects);
  const systemRole = (session.user as { systemRole?: string }).systemRole ?? "member";
  const canCreateProject =
    systemRole === "admin" || projects.some((p) => p.role === "manager");

  return (
    <ProjectsView
      projects={projects}
      activeProjectId={activeProjectId}
      canCreateProject={canCreateProject}
    />
  );
}
