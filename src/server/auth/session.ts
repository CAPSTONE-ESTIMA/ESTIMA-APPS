import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from ".";

export const getSession = cache(async () => {
  const requestHeaders = await headers();
  // No session cookie means no database connection is needed for public visitors.
  if (!requestHeaders.get("cookie")?.includes("better-auth.session_token=")) return null;
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  // Block deactivated accounts (UC-02 S-3)
  if ((session.user as { isActive?: boolean }).isActive === false) return null;
  return session;
});

export async function requirePageSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
