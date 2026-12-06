import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { shopifyVerifySessionToken } from "@/lib/integrations/shopify";

export const dynamic = "force-dynamic";

/**
 * What the embedded app shows inside the Shopify admin: this store's connection to Renaissance
 * Commerce, and nothing else.
 *
 * Authenticated by the session token App Bridge attaches, never by a cookie — third-party
 * cookies inside the admin iframe are unreliable, and session tokens are what Shopify requires
 * an embedded app to use. The token names the store, so a caller can only ever learn about the
 * store whose admin they are signed in to.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const session = shopifyVerifySessionToken(auth.startsWith("Bearer ") ? auth.slice(7) : null);
  if (!session) return NextResponse.json({ error: "invalid session" }, { status: 401, headers: { "cache-control": "no-store" } });

  const db = supabaseAdmin();
  const { data: link } = await db
    .from("integrations")
    .select("tenant_id, connected, last_sync_at, backfill_progress, last_error, tenants(name)")
    .eq("provider", "shopify")
    .eq("external_id", session.shop)
    .maybeSingle();

  let body: Record<string, unknown>;
  if (link) {
    const tenant = link.tenants as unknown as { name?: string } | null;
    body = {
      state: link.connected ? "linked" : "reconnect",
      shop: session.shop,
      brand: tenant?.name ?? null,
      lastSyncAt: link.last_sync_at,
      historyLoaded: link.backfill_progress == null ? null : Math.min(1, Number(link.backfill_progress)),
      problem: link.last_error ?? null,
    };
  } else {
    const { data: pending } = await db.from("shopify_pending_installs").select("shop").eq("shop", session.shop).maybeSingle();
    body = { state: pending ? "pending" : "unlinked", shop: session.shop };
  }
  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
}
