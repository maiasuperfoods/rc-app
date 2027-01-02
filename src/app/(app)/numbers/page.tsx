import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getContext } from "@/lib/data";
import { buildSnapshot } from "@/lib/snapshot";
import { runForecast } from "@/lib/calc/forecast";
import { briefDay, briefHeadline } from "@/lib/calc/brief";
import { fmtMoney } from "@/components/ui";

export const metadata = { title: "Numbers · Renaissance Commerce" };

const short = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(Math.abs(n) >= 100000 ? 0 : 1).replace(/\.0$/, "")}K` : `$${Math.round(n)}`);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", day: "numeric", month: "short" });

function HubCard({ href, eyebrow, title, sub, tone }: { href: string; eyebrow: string; title: string; sub: string; tone?: "bad" | "warn" }) {
  return (
    <Link href={href} className="card p-4 flex items-center gap-3 active:bg-hover transition">
      <div className="flex-1 min-w-0">
        <div className="label">{eyebrow}</div>
        <div className="text-ink font-medium leading-snug mt-1">{title}</div>
        <div className={`text-sm mt-0.5 ${tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-mute"}`}>{sub}</div>
      </div>
      <ChevronRight size={20} strokeWidth={1.75} className="text-mute shrink-0" aria-hidden />
    </Link>
  );
}

/**
 * The Numbers tab on a phone: one card per page, each saying that page's headline, so the answer is
 * often on this screen and the tap is only for the detail. On a computer the pages are one click
 * apart in the second row, but this page works there too.
 */
export default async function NumbersPage() {
  const ctx = await getContext({ requireTenant: true });
  const t = ctx.tenant!;
  const today = new Date().toISOString().slice(0, 10);
  const [s, saved] = await Promise.all([buildSnapshot(ctx.db, t), ctx.db.forecastInputs(t.id)]);
  const has = s.daily.length > 0;
  const m = s.week.metrics;
  const limit = s.ue.blended?.allowableCac ?? null;
  const brief = has ? briefHeadline(m, s.week.previous, limit) : null;

  const res = saved ? runForecast(saved) : null;
  const lowIdx = res ? res.cash.reduce((b, c, i) => (c.closing < res.cash[b].closing ? i : b), 0) : -1;
  const low = res && lowIdx >= 0 ? res.cash[lowIdx].closing : null;
  const week = res?.weeks.find((w) => today >= w.start && today <= w.end) ?? null;
  const todaySpend = res && week ? res.lines.reduce((a, l) => a + (l.weeks[week.idx - 1]?.spend ?? 0), 0) / Math.max(1, week.activeDays) : null;

  const reorder = s.forecasts.filter((f) => f.reorderStatus === "overdue" || f.reorderStatus === "soon");
  const soonest = [...s.forecasts].filter((f) => f.stockoutDate).sort((a, b) => a.stockoutDate!.localeCompare(b.stockoutDate!))[0];
  const failing = s.ue.offers.filter((o) => !o.passesRule).length;

  return (
    <div className="space-y-3 max-w-2xl">
      <header className="mb-1">
        <div className="label text-gold-soft">{t.name}</div>
        <h1 className="display text-3xl leading-9 mt-1.5">Your numbers</h1>
      </header>

      <HubCard
        href="/wbr"
        eyebrow={has ? `Weekly brief · ${briefDay(s.week.start)} to ${briefDay(s.week.end)}` : "Weekly brief"}
        title={brief ? brief.headline.replace(/\.$/, "") : "Your first brief arrives after your store is connected"}
        sub={has ? `Revenue ${short(m.revenue)} · ${short(m.contributionMargin)} left after ads` : "Connect Shopify to start it"}
      />
      <HubCard
        href="/unit-economics"
        eyebrow="Profit per order"
        title={limit != null ? `Your limit is ${fmtMoney(limit)} per new customer` : "Set the most you can pay for a customer"}
        sub={limit == null ? "Enter one product cost and one offer" : has && m.newCustomers > 0 ? `You paid ${fmtMoney(m.ncpa)} last week${failing ? ` · ${failing} offer${failing === 1 ? "" : "s"} under the 85% rule` : ""}` : failing ? `${failing} offer${failing === 1 ? "" : "s"} under the 85% rule` : "Every offer passes the 85% rule"}
        tone={limit != null && has && m.newCustomers > 0 && m.ncpa > limit ? "bad" : undefined}
      />
      <HubCard
        href="/forecast"
        eyebrow="Forecast and cash"
        title={!res || low == null ? "Build your forecast to see where cash is heading" : low < saved!.cashBuffer ? `Cash drops to ${short(low)} in the week of ${day(res.weeks[lowIdx].start)}` : `Cash stays above your ${short(saved!.cashBuffer)} buffer`}
        sub={!res || low == null ? "Your store fills in most of it" : low < saved!.cashBuffer ? `${short(saved!.cashBuffer - low)} under your buffer` : `Lowest point ${short(low)}, week of ${day(res.weeks[lowIdx].start)}`}
        tone={res && low != null && low < saved!.cashBuffer ? "bad" : undefined}
      />
      <HubCard
        href="/spend"
        eyebrow="Daily spend"
        title={todaySpend != null ? `Your forecast says to spend ${fmtMoney(todaySpend)} today` : saved ? "Today is outside your forecast" : "Needs your forecast first"}
        sub={todaySpend != null ? "Enter yesterday to see push, hold or pull back" : "Targets come from the forecast"}
      />
      <HubCard
        href="/inventory"
        eyebrow="Stock"
        title={s.forecasts.length === 0 ? "Stock levels arrive after the first Shopify sync" : reorder.length ? `${reorder.length} product${reorder.length === 1 ? "" : "s"} to reorder` : "Every product is covered"}
        sub={s.forecasts.length === 0 ? "Add supplier lead times meanwhile" : soonest ? `${soonest.variantTitle} runs out ${day(soonest.stockoutDate!)}` : "No stock-out inside 90 days"}
        tone={s.forecasts.some((f) => f.reorderStatus === "overdue") ? "bad" : reorder.length ? "warn" : undefined}
      />
    </div>
  );
}
