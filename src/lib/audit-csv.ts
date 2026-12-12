export interface AuditCsvRow {
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
  projectCode: string | null;
  projectId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

export const AUDIT_CSV_HEADERS = [
  "Timestamp (UTC)",
  "Actor Name",
  "Actor Email",
  "Project",
  "Action",
  "Entity Type",
  "Entity ID",
  "Summary",
  "Changed Fields",
] as const;

/**
 * Escapes a CSV cell (RFC 4180) and neutralises spreadsheet formula injection
 * (cells starting with =, +, -, @, tab, or CR are prefixed with a single quote).
 */
export function escapeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function changedFields(metadata: Record<string, unknown> | undefined): string {
  const changes = metadata?.changes;
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) return "";
  return Object.keys(changes).join("; ");
}

/**
 * Builds an Excel-friendly CSV (UTF-8 BOM, CRLF line endings) from audit rows.
 */
export function buildAuditCsv(rows: readonly AuditCsvRow[]): string {
  const lines = [AUDIT_CSV_HEADERS.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.createdAt,
        row.actorName ?? "System",
        row.actorEmail ?? "",
        row.projectCode ?? row.projectId ?? "Global",
        row.action,
        row.entityType,
        row.entityId,
        row.summary,
        changedFields(row.metadata),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

export interface AuditSearchable {
  action: string;
  entityType: string;
  entityId: string;
  projectCode: string | null;
  summary: string;
  actorName: string | null;
  actorEmail: string | null;
  metadata: Record<string, unknown>;
}

/**
 * Case-insensitive text match used by the Audit Trail tab (mirrors the server-side search).
 */
export function matchesAuditSearch(log: AuditSearchable, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    log.action,
    log.entityType,
    log.entityId,
    log.projectCode ?? "",
    log.summary,
    log.actorName ?? "",
    log.actorEmail ?? "",
    JSON.stringify(log.metadata),
  ].some((field) => field.toLowerCase().includes(q));
}

export function buildAuditExportFilename(scope: string | null, now = new Date()): string {
  const safeScope = (scope ?? "global").replace(/[^A-Za-z0-9_-]+/g, "-").toLowerCase();
  return `estima-audit-trail-${safeScope}-${now.toISOString().slice(0, 10)}.csv`;
}
