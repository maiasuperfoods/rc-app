import { NextResponse, after, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { decrypt, encrypt } from "@/lib/crypto";
import { saveCredentials } from "@/lib/integrations/store";
import { firstSync } from "@/lib/jobs/sync";
import type { Credentials } from "@/lib/integrations/types";
import {
  SHOPIFY_SCOPES,
  ShopifyTokenError,
  shopifyClaimToken,
  shopifyCredentials,
  shopifyTokenExchange,
  shopifyVerifySessionToken,
} from "@/lib/integrations/shopify";

export const dynamic = "force-dynamic";
// A reconnect starts a sync after the response goes out.
export const maxDuration = 300;

const NO_STORE = { "cache-control": "no-store" };

/**
 * The embedded app's backend: connects this store and reports its status.
 *
 * Authenticated by the ID token App Bridge issues, never by a cookie — third-party cookies inside
 * the admin iframe are unreliable, and ID tokens are what Shopify requires an embedded app to use.
 * The token names the store, so a caller can only ever act on the store whose admin they are
 * signed in to.
 *
 * Shopify installs the app itself (managed installation): there is no OAuth redirect, so opening
 * the app is the first moment we can get an access token. This route swaps the ID token for one
 * (token exchange) whenever the store has no working token — a fresh install, a reinstall, or a
 * connection whose refresh token has lapsed. A store already linked to a brand is reconnected on
 * the spot; a new one is parked until its owner signs in, with a signed claim the page hands over.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  const session = shopifyVerifySessionToken(idToken);
  if (!session) return retry();
  const shop = session.shop;

  const db = supabaseAdmin();
  const { data: link } = await db
    .from("integrations")
    .select("tenant_id, connected, last_sync_at, backfill_progress, last_error, credentials_enc, tenants(name)")
    .eq("provider", "shopify")
    .eq("external_id", shop)
    .maybeSingle();

  try {
    if (link) {
      const tenant = link.tenants as unknown as { name?: string } | null;
      let { connected, last_error: problem } = link;
      if (!connected || !hasRefreshToken(link.credentials_enc) || (problem && /expired|reconnect/i.test(problem))) {
        // Uninstalled and reinstalled, expired, or a token from before expiring tokens: get a
        // fresh pair and put it straight back on the brand it belongs to.
        const creds = shopifyCredentials(shop, await shopifyTokenExchange(shop, idToken!));
        await saveCredentials(db, link.tenant_id, "shopify", creds);
        await db.from("shopify_pending_installs").delete().eq("shop", shop);
        const tenantId = link.tenant_id as string;
        after(() => firstSync(tenantId));
        connected = true;
        problem = null;
      }
      return NextResponse.json(
        {
          state: "linked",
          shop,
          brand: tenant?.name ?? null,
          lastSyncAt: link.last_sync_at,
          historyLoaded: link.backfill_progress == null ? null : Math.min(1, Number(link.backfill_progress)),
          problem,
        },
        { headers: NO_STORE },
      );
    }

    // Not linked to a brand yet. Park a token (refreshing a parked one that is close to running
    // out) so the store links the moment its owner signs in.
    const { data: pending } = await db.from("shopify_pending_installs").select("credentials_enc").eq("shop", shop).maybeSingle();
    if (!pending || !parkedTokenUsable(pending.credentials_enc)) {
      const creds = shopifyCredentials(shop, await shopifyTokenExchange(shop, idToken!));
      const { error } = await db.from("shopify_pending_installs").upsert({
        shop,
        credentials_enc: encrypt(JSON.stringify(creds)),
        scopes: SHOPIFY_SCOPES,
        claimed_at: null,
        claimed_tenant_id: null,
      });
      if (error) throw new Error(error.message);
    }
    return NextResponse.json({ state: "pending", shop, claim: shopifyClaimToken(shop) }, { headers: NO_STORE });
  } catch (e) {
    // Shopify answers 400 when the ID token is stale; App Bridge fetches a new one and retries.
    if (e instanceof ShopifyTokenError && e.status === 400) return retry();
    console.error(`[shopify-session] ${shop}:`, e);
    return NextResponse.json({ error: "We couldn't connect this store just now. Reload the page to try again." }, { status: 502, headers: NO_STORE });
  }
}

function retry() {
  return NextResponse.json({ error: "invalid session" }, { status: 401, headers: { ...NO_STORE, "X-Shopify-Retry-Invalid-Session-Request": "1" } });
}

function read(enc: string | null | undefined): Credentials | null {
  if (!enc) return null;
  try {
    return JSON.parse(decrypt(enc)) as Credentials;
  } catch {
    return null;
  }
}

function hasRefreshToken(enc: string | null | undefined) {
  return Boolean(read(enc)?.refreshToken);
}

/** A parked token pair is worth keeping while its refresh token has more than a week left. */
function parkedTokenUsable(enc: string | null | undefined) {
  const c = read(enc);
  if (!c?.refreshToken || !c.refreshExpiresAt) return false;
  return new Date(c.refreshExpiresAt).getTime() - Date.now() > 7 * 86400000;
}
