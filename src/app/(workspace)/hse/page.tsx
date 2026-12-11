import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { OutOfScopeNotice } from "@/components/layout/out-of-scope-notice";

export const metadata: Metadata = {
  title: "HSE — Fase Lanjutan",
};

export default async function HsePage() {
  await requirePageSession();
  return (
    <OutOfScopeNotice
      moduleName="HSE"
      proposalRef="Subbab 3.4.1.c & 5.3.5"
      explanation="Sesuai Batasan Perancangan Proposal Capstone, fungsi HSE mendalam direncanakan pada tahap pengembangan lanjutan setelah modul inti pengendalian proyek (WBS, Progress & Evidence Scaffolding/Insulation, QA/QC, Manpower/Material, dan Integrasi Excel) stabil."
      recommendedHref="/quality"
      recommendedLabel="Buka Modul QA/QC & Inspeksi"
    />
  );
}
