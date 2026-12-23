import type { NextRequest } from "next/server";
import { exportProgressWorkbook } from "@/server/services/progress-report.service";
import { xlsxResponse } from "@/server/http/xlsx-response";
import { isProgressReportTemplate } from "@/lib/progress-report";

export const runtime = "nodejs";

/**
 * GET /api/reports/progress?projectId=&template=weekly|monthly|weighted|full&period=week|month&n=
 * Work Item progress workbook with separate Approved and Pending columns (SCRUM-75).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const projectId = params.get("projectId")?.trim().slice(0, 64) ?? "";
  const template = params.get("template");
  if (!projectId) return Response.json({ error: "Project wajib dipilih." }, { status: 400 });
  if (!isProgressReportTemplate(template)) {
    return Response.json({ error: "Template laporan tidak dikenal." }, { status: 400 });
  }
  const period = params.get("period") === "month" ? "month" : "week";
  return xlsxResponse("progress-export", () =>
    exportProgressWorkbook(projectId, template, period, Number(params.get("n") ?? "1"))
  );
}
