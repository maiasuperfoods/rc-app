import Link from "next/link";
import { getContext } from "@/lib/data";
import { Pill, timeAgo } from "@/components/ui";
import { ShopifyConnect } from "@/components/shopify-connect";
import type { IntegrationStatus } from "@/lib/types";
import { ConnectButton } from "./connect";
import { PendingShopifyInstall } from "./pending";

// Claiming a store from this page starts its first sync (pending-actions.ts); give it room.
export const maxDuration = 300;

type Feed = Exclude<IntegrationStatus["provider"], "anthropic">;

const PROVIDERS: Record<Feed, { name: string; powers: string; auth: "oauth" | "key"; must: boolean; how?: string }> = {
  shopify: { name: "Shopify", powers: "Weekly brief, Profit per order, Forecast and cash, Stock", auth: "oauth", must: true },
  meta: { name: "Meta Ads", powers: "Creative board", auth: "oauth", must: true, how: "You approve once in Meta and come straight back. Read-only: we never change, pause or create an ad." },
  triple_whale: { name: "Triple Whale", powers: "Blended ROAS and cost per new customer in the Weekly brief", auth: "key", must: true, how: "Create an API key with read access in your Triple Whale settings, then paste it here with your .myshopify.com address." },
  lifetimely: { name: "Lifetimely", powers: "Repeat purchase and lifetime value in the Weekly brief", auth: "key", must: false, how: "Paste the API key from your Lifetimely settings." },
  commslayer: { name: "Commslayer", powers: "Support tickets and refund reasons in the Weekly brief", auth: "key", must: false, how: "Paste the API key and account ID from your Commslayer settings." },
};
const ORDER: Feed[] = ["shopify", "meta", "triple_whale", "lifetimely", "commslayer"];
const SHOPIFY_ACCESS: [string, string][] = [
  ["Orders and refunds", "Weekly brief, forecast"],
  ["Products and prices", "Profit per order"],
  ["Customers", "New against returning customers"],
  ["Stock levels", "Days of stock left"],
];

function headline(feeds: IntegrationStatus[]) {
  const on = feeds.filter((s) => s.connected);
  if (on.length === 0) return "Nothing is connected yet";
  const broken = on.filter((s) => s.lastError).length;
  const loading = on.some((s) => s.backfillProgress != null);
  const last = on.map((s) => s.lastSyncAt).filter(Boolean).sort().pop() ?? null;
  const fresh = loading ? "Your history is still loading" : last ? `Your data was updated ${timeAgo(last)}` : "Your first sync has not finished yet";
  return broken ? `${fresh}, and ${broken === 1 ? "one source needs" : `${broken} sources need`} you` : fresh;
}

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext({ requireTenant: true });
  const t = ctx.tenant!;
  const statuses = await ctx.db.integrations(t.id);
  const byProvider = new Map(statuses.map((s) => [s.provider, s]));
  const feeds = ORDER.map((p) => byProvider.get(p)).filter((s): s is IntegrationStatus => Boolean(s));
  const broken = feeds.filter((s) => s.connected && s.lastError);
  const loading = feeds.filter((s) => s.connected && s.backfillProgress != null);

  return (
    <div className="space-y-5">
      <PendingShopifyInstall ctx={ctx} />
      <header className="max-w-3xl">
        <div className="label text-gold-soft">Settings and connections · {t.name}</div>
        <h1 className="display text-3xl leading-9 md:text-4xl md:leading-[2.75rem] mt-2">{headline(feeds)}</h1>
        <p className="text-dim text-sm mt-2">Connect each source once. Keys are stored encrypted and never shown again. If something stops syncing, it says so here in plain words and your coach is told.</p>
      </header>

      {sp.error && <div className="rounded-lg bg-bad-dim text-bad text-sm px-4 py-3" role="alert">{sp.error}</div>}

      {broken.map((s) => {
        const p = PROVIDERS[s.provider as Feed];
        return (
          <section key={s.provider} className="card border-bad/40 p-5 flex flex-wrap items-center gap-4" aria-label={`${p.name} needs you`}>
            <div className="flex-1 min-w-56">
              <div className="text-ink font-medium">{p.name} stopped syncing{s.lastSyncAt ? `. Last good sync ${timeAgo(s.lastSyncAt)}` : ""}</div>
              <p className="text-sm text-dim mt-1">{s.lastError}</p>
              <p className="text-xs text-mute mt-1">Until it is reconnected, these stay frozen: {p.powers}.</p>
            </div>
            <ConnectButton provider={s.provider} auth={p.auth} connected needsReconnect demo={ctx.demo} />
          </section>
        );
      })}

      {loading.map((s) => {
        const p = PROVIDERS[s.provider as Feed];
        const pct = Math.round((s.backfillProgress ?? 0) * 100);
        return (
          <section key={s.provider} className="card p-5" aria-label={`${p.name} history loading`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-ink font-medium">{p.name} is connected. Loading your history, {pct}% done.</div>
              <div className="text-xs text-mute">Updates by itself</div>
            </div>
            <div className="h-1.5 bg-hover rounded-full overflow-hidden mt-3"><div className="h-full bg-gold" style={{ width: `${pct}%` }} /></div>
            <p className="text-sm text-dim mt-3">
              You do not need to keep this page open. Recent days load first, so pages fill in as their data arrives.{" "}
              {s.provider === "shopify" && (
                <>
                  <Link href="/unit-economics" className="text-gold-soft underline underline-offset-2">Profit per order</Link> is ready to use now.
                </>
              )}
            </p>
          </section>
        );
      })}

      <section className="card divide-y divide-line" aria-label="Connections">
        <div className="px-5 py-3 label">Connections</div>
        {feeds.map((s) => {
          const p = PROVIDERS[s.provider as Feed];
          const needsStore = s.provider === "shopify" && !s.connected && !ctx.demo;
          return (
            <div key={s.provider} id={s.provider} className="px-5 py-4 scroll-mt-24">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex-1 min-w-56">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-ink font-medium">{p.name}</span>
                    {s.connected ? <Pill tone={s.lastError ? "bad" : "good"}>{s.lastError ? "Needs you" : "Healthy"}</Pill> : <Pill tone={p.must ? "gold" : "mute"}>{p.must ? "Not connected" : "Optional"}</Pill>}
                  </div>
                  <div className="text-sm text-mute mt-0.5">Powers: {p.powers}</div>
                  {s.connected && <div className="text-xs text-mute mt-0.5">{s.lastSyncAt ? `Synced ${timeAgo(s.lastSyncAt)}` : "First sync in progress"}</div>}
                </div>
                {!needsStore && <ConnectButton provider={s.provider} auth={p.auth} connected={s.connected} needsReconnect={Boolean(s.lastError)} demo={ctx.demo} />}
              </div>
              {!s.connected && p.how && <p className="text-xs text-mute mt-2 max-w-2xl">{p.how}</p>}
              {needsStore && (
                <div className="grid gap-5 lg:grid-cols-2 mt-4">
                  <div>
                    <p className="text-sm text-dim mb-3">Type your store address and approve once in Shopify. You are sent there, then straight back here.</p>
                    <ShopifyConnect returnTo="/integrations" />
                  </div>
                  <div className="rounded-lg border border-line p-4">
                    <div className="text-sm font-semibold text-ink mb-2">What Shopify will ask you to approve</div>
                    <table className="w-full text-sm">
                      <thead><tr className="text-left text-xs text-mute"><th className="font-normal pb-1.5">Access</th><th className="font-normal pb-1.5">Used for</th></tr></thead>
                      <tbody className="divide-y divide-line">
                        {SHOPIFY_ACCESS.map(([a, u]) => (
                          <tr key={a}><td className="py-1.5 pr-3 text-ink">{a}</td><td className="py-1.5 text-dim">{u}</td></tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="text-xs text-mute mt-3">All four are read-only, so nothing in your store can be changed from here. See the <a href="/policy" className="underline underline-offset-2">privacy policy</a> for what is kept. You can disconnect at any time by removing the app in Shopify.</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="card-elev p-5">
        <div className="text-sm font-semibold text-ink">Prefer a spreadsheet?</div>
        <p className="text-sm text-dim mt-1 max-w-2xl">
          A spreadsheet works for every connection. Export your orders from Shopify, or your own cash-flow sheet, and upload it on <Link href="/unit-economics" className="text-gold-soft underline underline-offset-2">Profit per order</Link> or <Link href="/inventory" className="text-gold-soft underline underline-offset-2">Stock</Link>. Column names are matched for you.
        </p>
      </section>
    </div>
  );
}
