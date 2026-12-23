import "server-only";
import { ReportInputError } from "@/server/services/insulation-report.service";

/** Runs an .xlsx export and maps its result or error to an HTTP response. */
export async function xlsxResponse(
  label: string,
  run: () => Promise<{ content: ArrayBuffer | Uint8Array; filename: string }>
): Promise<Response> {
  try {
    const { content, filename } = await run();
    return new Response(content as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof ReportInputError) return Response.json({ error: err.message }, { status: 422 });
    const message = err instanceof Error ? err.message : "";
    if (message === "Unauthenticated") {
      return Response.json({ error: "Sesi berakhir. Silakan login kembali." }, { status: 401 });
    }
    if (message === "Forbidden") {
      return Response.json(
        { error: "Export Excel hanya untuk Project Control, Planner, Project Manager, atau Admin." },
        { status: 403 }
      );
    }
    console.error(`[${label}] failed`, err);
    return Response.json({ error: "Gagal membuat file Excel." }, { status: 500 });
  }
}
