import { PassThrough, Readable } from "node:stream";
import type { NextRequest } from "next/server";
import { ReportInputError, exportInsulationProgressWorkbook } from "@/server/services/insulation-report.service";

export const runtime = "nodejs";

/**
 * GET /api/reports/insulation-progress?projectId=&period=week|month&n=
 * Streams the client "Quantity Progress Sheet Insulation" workbook (.xlsx) for one week
 * (W-n + WP-n) or one month (W×4 + M-n + WP×4 + MP-n). Approved progress only (SCRUM-86).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const projectId = params.get("projectId")?.trim().slice(0, 64) ?? "";
  const period = params.get("period") === "month" ? "month" : "week";
  const index = Number(params.get("n") ?? "1");

  if (!projectId) {
    return Response.json({ error: "Project wajib dipilih." }, { status: 400 });
  }

  try {
    const { workbook, filename, rowCount } = await exportInsulationProgressWorkbook(projectId, period, index);
    const stream = new PassThrough();
    workbook.xlsx.write(stream).catch((err: unknown) => {
      console.error("[insulation-export] stream failed", err);
      stream.destroy(err instanceof Error ? err : new Error("export failed"));
    });

    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "no-store",
        "X-Report-Row-Count": String(rowCount),
      },
    });
  } catch (err) {
    if (err instanceof ReportInputError) {
      return Response.json({ error: err.message }, { status: 422 });
    }
    const message = err instanceof Error ? err.message : "";
    if (message === "Unauthenticated") {
      return Response.json({ error: "Sesi berakhir. Silakan login kembali." }, { status: 401 });
    }
    if (message === "Forbidden") {
      return Response.json(
        { error: "Export Excel progress insulasi hanya untuk Project Control, Project Manager, atau Admin." },
        { status: 403 }
      );
    }
    console.error("[insulation-export] failed", err);
    return Response.json({ error: "Gagal membuat file Excel." }, { status: 500 });
  }
}
