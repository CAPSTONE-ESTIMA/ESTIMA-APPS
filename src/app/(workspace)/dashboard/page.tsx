import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, FolderKanban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requirePageSession } from "@/server/auth/session";
import { getActiveProjectId, listMyProjects } from "@/server/services/project.service";
import { getActiveProjectDashboard, getProjectKpis } from "@/server/services/dashboard.service";
import { DashboardKpis, PortfolioTable } from "@/features/dashboard/dashboard-kpis";
import { DashboardModules } from "@/features/dashboard/dashboard-modules";
import { DashboardRefresh } from "@/features/dashboard/dashboard-refresh";
import { summarizeKpis } from "@/lib/dashboard-kpi";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string | string[] }>;
}) {
  const session = await requirePageSession();
  const [{ scope }, projects] = await Promise.all([searchParams, listMyProjects()]);
  const systemRole = (session.user as { systemRole?: string }).systemRole ?? "member";
  const activeProjectId = await getActiveProjectId(projects);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  // Tampilan lintas proyek hanya untuk Management (dan admin), dan hanya proyek yang mereka ikuti.
  const portfolio = projects.filter((p) => systemRole === "admin" || p.role === "management");
  const canSeePortfolio = portfolio.length > 1;
  const isPortfolio = canSeePortfolio && scope !== "project";

  const [active, portfolioKpis] = await Promise.all([
    activeProject ? getActiveProjectDashboard(activeProject, systemRole) : null,
    isPortfolio ? getProjectKpis(portfolio) : [],
  ]);
  const totals = summarizeKpis(isPortfolio ? portfolioKpis : active ? [active.kpi] : []);
  const updatedAt = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isPortfolio
              ? `Lintas ${portfolio.length} proyek`
              : activeProject
              ? `${activeProject.code}, ${activeProject.name}`
              : "Belum ada proyek"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {canSeePortfolio && (
            <nav className="flex rounded-md border bg-white p-0.5 text-sm" aria-label="Cakupan Dashboard">
              {[
                { href: "/dashboard", label: "Semua proyek", current: isPortfolio },
                { href: "/dashboard?scope=project", label: "Proyek aktif", current: !isPortfolio },
              ].map((tab) => (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={tab.current ? "page" : undefined}
                  className={cn(
                    "rounded px-3 py-1.5",
                    tab.current ? "bg-primary font-medium text-primary-foreground" : "text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {tab.label}
                </Link>
              ))}
            </nav>
          )}
          <DashboardRefresh updatedAt={updatedAt} />
        </div>
      </div>

      {activeProject ? (
        <DashboardKpis
          totals={totals}
          activeProjects={projects.filter((p) => p.status === "active").length}
          totalProjects={projects.length}
          isPortfolio={isPortfolio}
        />
      ) : (
        <section className="rounded-md border bg-white p-6 md:p-8">
          <div className="mb-4 flex size-11 items-center justify-center rounded-md bg-slate-100">
            <FolderKanban className="size-5" />
          </div>
          <h2 className="text-lg font-semibold">Mulai dari proyek pertama</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            Dashboard terisi setelah Anda memiliki proyek. Buat proyek baru, atau minta Project Manager menambahkan Anda
            sebagai anggota.
          </p>
          <Button asChild className="mt-5">
            <Link href="/projects">
              Buka modul Projects <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        </section>
      )}

      {isPortfolio && <PortfolioTable rows={portfolioKpis} />}

      {active && activeProject && (
        <DashboardModules projectCode={activeProject.code} modules={active.modules} searchIndex={active.searchIndex} />
      )}
    </div>
  );
}
