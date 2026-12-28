import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt, encrypt } from "@/lib/crypto";
import type { Credentials } from "./types";
import { ShopifyTokenError, shopifyCredentials, shopifyNeedsRefresh, shopifyRefresh } from "./shopify";
import type { IntegrationStatus } from "@/lib/types";

export type Provider = IntegrationStatus["provider"];
/** Providers the sync worker pulls from. "anthropic" is deliberately absent: it is a key the
 *  brand supplies for the AI features, and there is nothing to pull from it. */
export const PROVIDERS: Provider[] = ["shopify", "meta", "triple_whale", "lifetimely", "commslayer"];

/** Credentials are encrypted at rest; this is the only place that reads or writes them. */
export async function saveCredentials(db: SupabaseClient, tenantId: string, provider: Provider, creds: Credentials) {
  const { error } = await db.from("integrations").upsert({
    tenant_id: tenantId,
    provider,
    connected: true,
    credentials_enc: encrypt(JSON.stringify(creds)),
    external_id: creds.externalId ?? null,
    last_error: null,
    backfill_progress: 0,
  });
  if (error) throw new Error(error.message);
}

export async function loadCredentials(db: SupabaseClient, tenantId: string, provider: Provider): Promise<Credentials | null> {
  const { data, error } = await db.from("integrations").select("credentials_enc").eq("tenant_id", tenantId).eq("provider", provider).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.credentials_enc) return null;
  return JSON.parse(decrypt(data.credentials_enc)) as Credentials;
}

export async function markSync(db: SupabaseClient, tenantId: string, provider: Provider, patch: { lastError?: string | null; backfillProgress?: number | null; synced?: boolean }) {
  const row: Record<string, unknown> = {};
  if (patch.lastError !== undefined) row.last_error = patch.lastError;
  if (patch.backfillProgress !== undefined) row.backfill_progress = patch.backfillProgress;
  if (patch.synced) row.last_sync_at = new Date().toISOString();
  await db.from("integrations").update(row).eq("tenant_id", tenantId).eq("provider", provider);
}

/** Replaces the stored credentials without touching sync state (used after a token refresh). */
export async function updateCredentials(db: SupabaseClient, tenantId: string, provider: Provider, creds: Credentials) {
  const { error } = await db.from("integrations").update({ credentials_enc: encrypt(JSON.stringify(creds)) }).eq("tenant_id", tenantId).eq("provider", provider);
  if (error) throw new Error(error.message);
}

/**
 * Shopify credentials with an access token that has time left on it, refreshing (and saving the
 * new pair) when the hour is nearly up. When the refresh token is gone for good — the app was
 * uninstalled, or it sat unused past 90 days — the store has to be opened in the Shopify admin
 * again, which runs token exchange; say so in plain words.
 */
export async function freshShopifyCredentials(db: SupabaseClient, tenantId: string, creds: Credentials): Promise<Credentials> {
  if (!shopifyNeedsRefresh(creds)) return creds;
  try {
    const next = shopifyCredentials(creds.externalId!, await shopifyRefresh(creds.externalId!, creds.refreshToken!));
    await updateCredentials(db, tenantId, "shopify", next);
    return next;
  } catch (e) {
    if (e instanceof ShopifyTokenError && e.final) {
      throw new Error("Your Shopify connection has expired. Open Renaissance Commerce from Apps in your Shopify admin to reconnect it.");
    }
    throw new Error("We couldn't reach Shopify on the last sync. We'll keep retrying.");
  }
}
