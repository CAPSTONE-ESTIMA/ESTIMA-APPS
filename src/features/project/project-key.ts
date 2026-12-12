export type ParsedProjectKey =
  | { kind: "id"; value: string }
  | { kind: "code"; value: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROJECT_CODE_PATTERN = /^[A-Za-z0-9_-]{2,40}$/;

/**
 * Parses the `[projectKey]` route segment, which may be a project UUID or a Project Code.
 * Returns `null` for malformed input (bad percent-encoding, illegal characters) so the
 * page can 404 without touching the database.
 */
export function parseProjectKey(raw: string | null | undefined): ParsedProjectKey | null {
  if (!raw) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }

  const value = decoded.trim();
  if (UUID_PATTERN.test(value)) return { kind: "id", value: value.toLowerCase() };
  if (PROJECT_CODE_PATTERN.test(value)) return { kind: "code", value: value.toUpperCase() };
  return null;
}

/** Canonical, human-friendly detail URL for a project (by Project Code). */
export function projectDetailHref(code: string): string {
  return `/projects/${encodeURIComponent(code)}`;
}
