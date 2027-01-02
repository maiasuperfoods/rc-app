import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getContext } from "@/lib/data";
import { buildSnapshot, type TenantSnapshot } from "@/lib/snapshot";
import { Card, Pill, fmtDate, fmtMoney, fmtPct, fmtX, timeAgo } from "@/components/ui";
import { pctChange } from "@/lib/calc/wbr";
import { loadRoadmap } from "@/lib/roadmap-load";
import { SETUP_LATER_COOKIE } from "@/app/onboarding/later";
import { streaks } from "@/lib/calc/checks";
import { Scorecard } from "@/components/scorecard";
import { InstallHint } from "@/components/install-app";

const PROVIDER = { shopify: "Shopify", meta: "Meta Ads", triple_whale: "Triple Whale", lifetimely: "Lifetimely", commslayer: "Commslayer", anthropic: "Claude" } as const;
const STALE_HOURS = 36;

interface Action { title: string; why: string; href: string; cta: string; tone: "bad" | "warn" | "gold" }

export default async function TodayPage() {
  const ctx = await getContext();
  if (!ctx.tenant) redirect(ctx.isCoach ? "/admin" : ctx.isVa ? "/admin/referrals" : "/onboarding");
  const t = ctx.tenant;
  // Setup comes first, unless the student chose "finish later": then Today opens for a day with
  // setup as the first thing on the list.
  const setupPending = !t.onboardingComplete && !ctx.isCoach;
  if (setupPending && !(await cookies()).has(SETUP_LATER_COOKIE)) redirect("/onboarding");
  const [s, roadmap] = await Promise.all([buildSnapshot(ctx.db, t), loadRoadmap(ctx.db, t).catch(() => null)]);
  const m = s.week.metrics;
  const p = s.week.previous;
  const limit = s.ue.blended?.allowableCac ?? null;
  const hasData = s.daily.length > 0;
  const actions = needsYou(s, limit);
  if (setupPending) actions.unshift({ title: "Finish setting up", why: "A few minutes are left. What you already entered is saved.", href: "/onboarding?step=1", cta: "Continue setup", tone: "gold" });
  const rmNext = roadmap?.view.next ?? null;
  const firstName = ctx.user.name?.trim().split(/\s+/)[0];
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const revDelta = pctChange(m.revenue, p.revenue);

  return (
    <div className="space-y-6">
      <header>
        <div className="label text-gold-soft">{today} · {t.name}</div>
        <h1 className="display text-4xl leading-10 md:text-[2.75rem] md:leading-[3rem] mt-2 max-w-3xl">{headline(hasData, actions.length, firstName)}</h1>
        {hasData && (
          <p className="text-dim text-sm mt-2">
            Last complete week, {fmtDate(s.week.start)} to {fmtDate(s.week.end)}. <Link href="/wbr" className="text-gold-soft underline underline-offset-2">Open the weekly brief</Link>
          </p>
        )}
      </header>

      {actions.length > 0 && (
        <section aria-label="Needs you now" className="card divide-y divide-line">
          <div className="px-5 py-3 label">Needs you now</div>
          {actions.map((a) => (
            <div key={a.title} className="px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${a.tone === "bad" ? "bg-bad" : a.tone === "warn" ? "bg-warn" : "bg-gold"}`} aria-hidden />
              <div className="flex-1 min-w-56">
                <div className="text-ink">{a.title}</div>
                <div className="text-sm text-mute mt-0.5">{a.why}</div>
              </div>
              <Link href={a.href} className={`btn ${a === actions[0] ? "btn-primary" : "btn-secondary"}`}>
                {a.cta}
              </Link>
            </div>
          ))}
        </section>
      )}

      {hasData ? (
        <div className="grid sm:grid-cols-3 gap-3">
          <Figure label="Revenue last week" value={fmtMoney(m.revenue)} note={revDelta != null && Number.isFinite(revDelta) ? `${revDelta >= 0 ? "Up" : "Down"} ${Math.abs(revDelta * 100).toFixed(0)}% on the week before` : undefined} />
          <Figure
            label="Cost per new customer"
            value={fmtMoney(m.ncpa)}
            tone={limit != null ? (m.ncpa > limit ? "bad" : "good") : undefined}
            note={limit != null ? `Your limit is ${fmtMoney(limit)}` : "Set your limit in Profit per order"}
            title="Ad spend divided by new customers"
          />
          <Figure label="Left after ads" value={fmtMoney(m.contributionMargin)} note={`${fmtPct(m.contributionMarginPct)} of revenue`} title="Revenue minus product, fulfilment, payment fees, refunds and ad spend" />
        </div>
      ) : (
        <section className="card-elev p-8">
          <div className="title text-xl">Your numbers appear here once your store is connected</div>
          <p className="text-dim text-sm mt-2 max-w-xl">Connecting Shopify takes about two minutes and is read-only. Profit per order works right now without any connection.</p>
          <div className="flex flex-wrap gap-2 mt-5">
            <Link href="/integrations" className="btn btn-primary">Connect your store</Link>
            <Link href="/unit-economics" className="btn btn-secondary">Open Profit per order</Link>
          </div>
        </section>
      )}

      <InstallHint />

      {hasData && <Scorecard streaks={streaks(s)} weekLabel={`week of ${new Date(`${s.week.start}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" })}`} />}

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Your next roadmap step" className="lg:col-span-1">
          {roadmap ? (
            <>
              <div className="text-ink">{rmNext ? rmNext.step.step.title : roadmap.start ? "Every step is done" : "Pick your starting point"}</div>
              <p className="text-sm text-mute mt-1">{rmNext ? `Phase ${rmNext.phase.index}: ${rmNext.phase.phase.title} · ${roadmap.view.done} of ${roadmap.view.total} steps done` : roadmap.start ? "Nothing left on the roadmap. Keep running the weekly brief." : "One question, then the course and tools line up in the order you need them."}</p>
              <Link href={rmNext ? `/roadmap#${rmNext.phase.phase.id}` : "/roadmap"} className="text-gold-soft text-sm mt-3 inline-flex items-center gap-1 hover:underline">
                Open the roadmap <ArrowRight size={14} />
              </Link>
            </>
          ) : (
            <p className="text-sm text-mute">The roadmap could not load just now. <Link href="/roadmap" className="text-gold-soft underline">Try opening it</Link></p>
          )}
        </Card>

        <Card title="Creative" hint="Last 30 days">
          {s.creative.winners.length === 0 ? (
            <p className="text-sm text-mute">No ad has cleared your winner line yet. {s.creative.launched2w} launched in the last two weeks.</p>
          ) : (
            <ul className="space-y-2">
              {s.creative.winners.slice(0, 3).map((a) => (
                <li key={a.adId} className="text-sm flex justify-between gap-2">
                  <span className="truncate text-dim">{a.label} <span className="text-mute">· {a.strategist}</span></span>
                  <span className="tabular-nums text-good shrink-0">{fmtX(a.ncRoas)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/creative" className="text-gold-soft text-sm mt-3 inline-flex items-center gap-1 hover:underline">
            Open the creative board <ArrowRight size={14} />
          </Link>
        </Card>

        <Card title="Stock" hint="Next reorder decision">
          {s.forecasts.length === 0 ? (
            <p className="text-sm text-mute">Add your supplier lead times to see reorder dates.</p>
          ) : (
            <ul className="space-y-2">
              {s.forecasts.slice(0, 3).map((f) => (
                <li key={f.skuId} className="text-sm flex justify-between gap-2">
                  <span className="truncate text-dim">{f.variantTitle}</span>
                  <Pill tone={f.reorderStatus === "overdue" ? "bad" : f.reorderStatus === "soon" ? "warn" : "good"}>
                    {f.reorderStatus === "ok" ? `${f.daysOfCover ?? "90+"} days left` : f.reorderStatus === "soon" ? `Reorder by ${f.reorderByDate}` : "Reorder now"}
                  </Pill>
                </li>
              ))}
            </ul>
          )}
          <Link href="/inventory" className="text-gold-soft text-sm mt-3 inline-flex items-center gap-1 hover:underline">
            Open stock <ArrowRight size={14} />
          </Link>
        </Card>
      </div>

      <nav aria-label="Everything in your workspace" className="pt-2">
        <div className="label mb-2">Everything in your workspace</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PLACES.map((g) => (
            <div key={g.title} className="card p-4">
              <div className="text-sm font-semibold text-ink">{g.title}</div>
              <p className="text-xs text-mute mt-0.5">{g.what}</p>
              <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
                {g.links.map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="text-sm text-gold-soft hover:underline">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}

/** The home page doubles as a map: every page a student has, grouped the way the top bar groups them. */
const PLACES: { title: string; what: string; links: [string, string][] }[] = [
  { title: "Roadmap", what: "The path through the program, and your next step on it.", links: [["/roadmap", "Roadmap"]] },
  { title: "Numbers", what: "What happened last week, what an order earns you, and where cash is heading.", links: [["/wbr", "Weekly brief"], ["/unit-economics", "Profit per order"], ["/forecast", "Forecast and cash"], ["/spend", "Daily spend"], ["/inventory", "Stock"]] },
  { title: "Brand and creative", what: "Who you sell to, and which ads are winning.", links: [["/creative", "Creative board"], ["/brand-book", "Brand Book"]] },
  { title: "Coaching", what: "Your goal, your calls and what was agreed on them.", links: [["/coaching", "Coaching"]] },
  { title: "Learn", what: "The course, Da Vinci, and the vaults of proven pages and funnels.", links: [["/knowledge-base", "Course"], ["/da-vinci", "Da Vinci"], ["/resources", "Resources"], ["/resources/partners", "Partner program"]] },
  { title: "You", what: "Your details, how you sign in, and what is connected.", links: [["/account", "My account"], ["/integrations", "Settings and connections"]] },
];

function headline(hasData: boolean, n: number, name?: string) {
  const who = name ? `, ${name}` : "";
  if (!hasData) return `Connect your store to see today${who}`;
  if (n === 0) return `Nothing needs you right now${who}`;
  const count = ["One thing needs", "Two things need", "Three things need", "Four things need"][n - 1] ?? `${n} things need`;
  return `${count} you today${who}`;
}

function Figure({ label, value, note, tone, title }: { label: string; value: string; note?: string; tone?: "good" | "bad"; title?: string }) {
  return (
    <div className="card p-4" title={title}>
      <div className="text-sm text-dim">{label}</div>
      <div className={`text-2xl font-bold mt-1 tabular-nums ${tone === "bad" ? "text-bad" : tone === "good" ? "text-good" : "text-ink"}`}>{value}</div>
      {note && <div className="text-xs text-mute mt-1">{note}</div>}
    </div>
  );
}

/** What to do today, most urgent first. Every line comes from the brand's own data; nothing here is generic advice. */
function needsYou(s: TenantSnapshot, limit: number | null): Action[] {
  const out: Action[] = [];
  const m = s.week.metrics;
  for (const i of s.integrations) {
    if (!i.connected) continue;
    const staleHours = i.lastSyncAt ? (Date.now() - new Date(i.lastSyncAt).getTime()) / 3600000 : null;
    if (i.lastError) out.push({ title: `${PROVIDER[i.provider]} stopped syncing`, why: i.lastError, href: "/integrations", cta: "Reconnect", tone: "bad" });
    else if (staleHours != null && staleHours > STALE_HOURS && i.provider !== "anthropic") out.push({ title: `${PROVIDER[i.provider]} has not synced since ${timeAgo(i.lastSyncAt)}`, why: "Numbers that depend on it are out of date.", href: "/integrations", cta: "Check the connection", tone: "warn" });
  }
  if (limit != null && s.daily.length > 0 && m.ncpa > limit) out.push({ title: `You paid ${fmtMoney(m.ncpa)} for each new customer last week. Your limit is ${fmtMoney(limit)}.`, why: "Find the ads that cost the most and turn them off before adding spend.", href: "/creative", cta: "See the ads", tone: "bad" });
  if (s.forecasts.some((f) => f.reorderStatus === "overdue")) out.push({ title: "A product is inside its reorder window", why: "Order now or it runs out before the next shipment lands.", href: "/inventory", cta: "Plan the order", tone: "bad" });
  else if (s.forecasts.some((f) => f.reorderStatus === "soon")) out.push({ title: "A reorder is coming up", why: "One product needs ordering soon to avoid running out.", href: "/inventory", cta: "See the date", tone: "warn" });
  if (s.ue.offers.length === 0) out.push({ title: "Enter what one unit costs you", why: "Five numbers give you the most you can pay for a customer.", href: "/unit-economics", cta: "Enter costs", tone: "gold" });
  else if (s.ue.offers.some((o) => !o.passesRule)) out.push({ title: "One offer is under the 85% margin rule", why: "Raise the price, add units or bring the landed cost down.", href: "/unit-economics", cta: "See which offer", tone: "warn" });
  if (!s.integrations.some((i) => i.connected && i.provider === "shopify")) out.push({ title: "Connect your Shopify store", why: "About two minutes, read-only. It fills in the weekly brief and cash forecast.", href: "/integrations", cta: "Connect Shopify", tone: "gold" });
  if (s.brandBook.avatars.length < 2) out.push({ title: "Write at least two avatars in your Brand Book", why: "You need to know who an ad is for before you brief it.", href: "/brand-book", cta: "Open Brand Book", tone: "gold" });
  return out.slice(0, 4);
}
