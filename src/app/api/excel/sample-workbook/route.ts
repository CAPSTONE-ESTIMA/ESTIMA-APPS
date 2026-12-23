import type { NextRequest } from "next/server";
import { exportSampleImportWorkbook } from "@/server/services/progress-report.service";
import { xlsxResponse } from "@/server/http/xlsx-response";

export const runtime = "nodejs";

/** GET /api/excel/sample-workbook?projectId= : sample import workbook filled with the project's Work Items (SCRUM-76). */
export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId")?.trim().slice(0, 64) ?? "";
  if (!projectId) return Response.json({ error: "Project wajib dipilih." }, { status: 400 });
  return xlsxResponse("import-sample", () => exportSampleImportWorkbook(projectId));
}
