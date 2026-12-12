import type { Metadata } from "next";
import { requirePageSession } from "@/server/auth/session";
import { OutOfScopeNotice } from "@/components/layout/out-of-scope-notice";

export const metadata: Metadata = {
  title: "Commercial — Fase Lanjutan",
};

export default async function CommercialPage() {
  await requirePageSession();
  return (
    <OutOfScopeNotice
      moduleName="Commercial / Billing & Variation Order Penuh"
      proposalRef="Subbab 3.4.1.b & 3.4.1.c"
      explanation="Sesuai Batasan Perancangan Proposal Capstone, ESTIMA Fase 1 tidak menggantikan ERP, accounting, billing mendalam, maupun Variation Order penuh. Kebutuhan pemantauan biaya sumber daya difokuskan pada Rekapitulasi Ringkas Biaya (Manpower & Material) di modul Reports (UC-18)."
      recommendedHref="/reports"
      recommendedLabel="Buka Reports & Rekap Biaya"
    />
  );
}
