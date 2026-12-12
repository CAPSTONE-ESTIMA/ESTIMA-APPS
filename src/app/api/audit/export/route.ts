import type { NextRequest } from "next/server";
import { listAuditTrail } from "@/server/services/audit.service";
import { AUDIT_QUERY_MAX_LIMIT } from "@/server/repositories/audit.repository";
import { buildAuditCsv, buildAuditExportFilename } from "@/lib/audit-csv";

function readParam(request: NextRequest, key: string, maxLength = 200): string | null {
  const value = request.nextUrl.searchParams.get(key)?.trim();
  if (!value || value === "all") return null;
  return value.slice(0, maxLength);
}

/**
 * GET /api/audit/export?projectId=&entityType=&q=
 * Read-only CSV export of the immutable audit trail using the same filters as the
 * Administration › Audit Trail tab. Authorization mirrors `listAuditTrail`.
 */
export async function GET(request: NextRequest) {
  const projectId = readParam(request, "projectId", 64);
  const entityType = readParam(request, "entityType", 64);
  const search = readParam(request, "q");

  try {
    const logs = await listAuditTrail({
      projectId,
      entityType,
      search,
      limit: AUDIT_QUERY_MAX_LIMIT,
    });

    const scope = projectId ? (logs[0]?.projectCode ?? projectId) : null;
    const filename = buildAuditExportFilename(scope);

    return new Response(buildAuditCsv(logs), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Audit-Row-Count": String(logs.length),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "Unauthenticated") {
      return Response.json({ error: "Sesi berakhir. Silakan login kembali." }, { status: 401 });
    }
    if (message === "Forbidden") {
      return Response.json({ error: "Anda tidak memiliki akses ke audit trail ini." }, { status: 403 });
    }
    console.error("[audit-export] failed", err);
    return Response.json({ error: "Gagal mengekspor audit trail." }, { status: 500 });
  }
}
