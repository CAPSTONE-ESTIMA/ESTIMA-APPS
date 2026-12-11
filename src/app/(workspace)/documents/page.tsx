import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { OutOfScopeNotice } from "@/components/layout/out-of-scope-notice";

export const metadata: Metadata = {
  title: "Documents — Terpadu di Evidence & Laporan",
};

export default async function DocumentsPage() {
  await requirePageSession();
  return (
    <OutOfScopeNotice
      moduleName="Document Control Terpisah"
      proposalRef="Tabel 3.2 & UC-P3 / UC-P7"
      explanation="Pada ruang lingkup fokus Proposal Capstone, pengelolaan evidence foto dan dokumen proyek diintegrasikan langsung pada transaksi Progress Lapangan, Inspeksi QA/QC, serta pertukaran workbook Excel/PDF yang terkontrol."
      recommendedHref="/planning"
      recommendedLabel="Buka Planning & Progress Evidence"
    />
  );
}
