import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/server/auth/session";
import {
  getActiveProjectId,
  getProjectDetailByKey,
  listMyProjects,
} from "@/server/services/project.service";
import { listProjectAuditHistory } from "@/server/services/audit.service";
import { listAllUsersRecord } from "@/server/repositories/admin.repository";
import { ProjectDetailView } from "@/features/project/project-detail-view";

export const metadata: Metadata = {
  title: "Project Detail",
};

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectKey: string }>;
}) {
  const session = await requirePageSession();
  const { projectKey } = await params;

  const project = await getProjectDetailByKey(projectKey);
  if (!project) notFound();

  const [myProjects, auditHistory, allUsers] = await Promise.all([
    listMyProjects(),
    listProjectAuditHistory(project.id, 12),
    project.role === "manager" ? listAllUsersRecord() : Promise.resolve([]),
  ]);
  const activeProjectId = await getActiveProjectId(myProjects);
  const availableUsers = allUsers
    .filter((u) => u.isActive)
    .map((u) => ({ id: u.id, name: u.name, email: u.email }));

  return (
    <ProjectDetailView
      project={project}
      isActiveWorkspace={project.id === activeProjectId}
      auditHistory={auditHistory}
      availableUsers={availableUsers}
      currentUserId={session.user.id}
    />
  );
}
