import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { OutOfScopeNotice } from "@/components/layout/out-of-scope-notice";

export const metadata: Metadata = {
  title: "Daily Reports — Terpadu di Planning & Progress",
};

export default async function DailyReportsPage() {
  await requirePageSession();
  return (
    <OutOfScopeNotice
      moduleName="Daily Reports Terpisah"
      proposalRef="Tabel 3.2 & UC-07 / UC-13"
      explanation="Pada ruang lingkup fokus Proposal Capstone, pencatatan capaian lapangan harian/periodik dipusatkan pada Entri Progress Lapangan & Evidence (UC-07/UC-08) serta Timesheet/Manhour di modul Manpower (UC-13) agar tidak terjadi pencatatan ganda."
      recommendedHref="/planning"
      recommendedLabel="Buka Input Progress & Persetujuan"
    />
  );
}
