import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { firstSync } from "@/lib/jobs/sync";
import { cookies } from "next/headers";
import { AuthFrame } from "@/components/auth-frame";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/server";
import { decrypt } from "@/lib/crypto";
import { saveCredentials } from "@/lib/integrations/store";
import { shopifyVerifyClaim } from "@/lib/integrations/shopify";
import type { Credentials } from "@/lib/integrations/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Where a merchant lands to link an installed store to their account.
 *
 * They arrive from the app inside the Shopify admin carrying a signed claim for that store
 * (?claim=), or from the OAuth install path carrying a cookie. If they are already signed in with
 * a brand, the store is attached here and they go straight to the dashboard. Otherwise they sign
 * in and come back to this page with the claim intact.
 */
export default async function ShopifyConnectedPage({ searchParams }: { searchParams: Promise<{ claim?: string }> }) {
  const { claim } = await searchParams;
  const shop = shopifyVerifyClaim(claim) ?? (await cookies()).get("rc_shopify_pending")?.value ?? null;
  const back = `/shopify/connected${claim ? `?claim=${encodeURIComponent(claim)}` : ""}`;

  let problem: string | null = null;
  const ctx = shop ? await getContext().catch(() => null) : null;
  if (shop && ctx?.user) {
    if (!ctx.tenant || ctx.demo) problem = "This account doesn't have a brand yet, so there is nothing to link the store to. Ask your coach to finish setting up your account.";
    else if (!ctx.canEdit) problem = "Your role on this brand can't change its connections. Ask the brand's owner to sign in and finish linking the store.";
    else {
      const db = supabaseAdmin();
      const { data } = await db.from("shopify_pending_installs").select("credentials_enc, claimed_tenant_id").eq("shop", shop).maybeSingle();
      if (data && (!data.claimed_tenant_id || data.claimed_tenant_id === ctx.tenant.id)) {
        await saveCredentials(db, ctx.tenant.id, "shopify", JSON.parse(decrypt(data.credentials_enc)) as Credentials);
        await db.from("shopify_pending_installs").delete().eq("shop", shop);
        const tenantId = ctx.tenant.id;
        after(() => firstSync(tenantId)); // registered before redirect(), which throws
        redirect("/?connected=shopify");
      }
      const { data: linked } = await db.from("integrations").select("tenant_id").eq("provider", "shopify").eq("external_id", shop).maybeSingle();
      if (linked?.tenant_id === ctx.tenant.id) redirect("/");
      problem = linked
        ? "This store is already linked to another brand."
        : "We couldn't find this store's installation. Open Renaissance Commerce from Apps in your Shopify admin, then press Sign in to finish again.";
    }
  }

  return (
    <AuthFrame>
      <h1 className="display text-2xl mb-2">{problem ? "Almost there" : "Store connected"}</h1>
      {problem ? (
        <p className="text-sm text-dim mb-6">{problem}</p>
      ) : (
        <>
          <p className="text-sm text-dim mb-6">
            {shop ? <><span className="text-ink">{shop}</span> is connected to Renaissance Commerce.</> : "Your Shopify store is connected to Renaissance Commerce."} Sign in and we&apos;ll link it to your
            brand, then your orders, products and inventory start loading.
          </p>
          <Link href={`/login?next=${encodeURIComponent(back)}`} className="btn btn-primary w-full justify-center">Sign in to finish</Link>
          <p className="text-xs text-mute text-center mt-4">
            Don&apos;t have an account yet? Your coach creates it when you join the program. You can close this window — the connection is saved.
          </p>
        </>
      )}
    </AuthFrame>
  );
}
