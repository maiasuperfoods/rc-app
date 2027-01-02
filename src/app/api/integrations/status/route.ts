import { NextResponse } from "next/server";
import { getDataSource, TENANT_COOKIE } from "@/lib/data";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

/**
 * Connection state for the active brand, polled by the history-loading panel. Returns only what
 * that panel draws: no credentials, no error text beyond the plain-language one already shown.
 */
export async function GET() {
  const db = await getDataSource();
  const user = await db.currentUser();
  if (!user) return NextResponse.json({ message: "Not signed in." }, { status: 401 });
  const [memberships, isCoach] = await Promise.all([db.memberships(user.id), db.isCoach(user.id)]);
  const tenants = isCoach ? await db.tenants("all") : await db.tenants(memberships.map((m) => m.tenantId));
  const wanted = (await cookies()).get(TENANT_COOKIE)?.value;
  const tenant = tenants.find((t) => t.id === wanted) ?? tenants[0];
  if (!tenant) return NextResponse.json({ message: "No brand." }, { status: 404 });
  const rows = await db.integrations(tenant.id);
  return NextResponse.json(
    { sources: rows.filter((r) => r.connected).map((r) => ({ provider: r.provider, progress: r.backfillProgress, lastSyncAt: r.lastSyncAt, error: Boolean(r.lastError) })) },
    { headers: { "cache-control": "no-store" } },
  );
}
