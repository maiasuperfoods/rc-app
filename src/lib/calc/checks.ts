import type { TenantSnapshot } from "@/lib/snapshot";
import type { WbrMetrics } from "@/lib/types";
import { pctChange } from "@/lib/calc/wbr";

/**
 * The four checks every brand is held to each week. The coach's Student success page, the
 * student's scorecard and call prep all read them from here, so a student and their coach can
 * never be looking at two different verdicts.
 */
export type CheckId = "revenue" | "limit" | "profit" | "margin";
export type CheckState = "hit" | "miss" | "na";
export interface Check { id: CheckId; label: string; state: CheckState; detail: string }

export const CHECK_LABEL: Record<CheckId, string> = {
  revenue: "Revenue up on last week",
  limit: "Cost per new customer inside the limit",
  profit: "Money left after ads",
  margin: "Every offer passes the 85% rule",
};

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const day = (iso: string, add: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + add * 86400000).toISOString().slice(0, 10);

function weekStates(m: WbrMetrics, prev: WbrMetrics | null, limit: number | null): Record<Exclude<CheckId, "margin">, CheckState> {
  return {
    revenue: prev && prev.revenue > 0 ? (m.revenue >= prev.revenue ? "hit" : "miss") : "na",
    limit: limit != null && m.newCustomers > 0 ? (m.ncpa <= limit ? "hit" : "miss") : "na",
    profit: m.revenue > 0 || m.adSpend > 0 ? (m.contributionMargin > 0 ? "hit" : "miss") : "na",
  };
}

/** This week's four verdicts, with the figure behind each. "na" means too little data to judge, not a miss. */
export function weeklyChecks(s: TenantSnapshot | null): Check[] {
  const has = Boolean(s && s.daily.length > 0);
  const m = s?.week.metrics ?? null;
  const p = s?.week.previous ?? null;
  const limit = s?.ue.blended?.allowableCac ?? null;
  const offers = s?.ue.offers ?? [];
  const st = has && m ? weekStates(m, p, limit) : { revenue: "na" as const, limit: "na" as const, profit: "na" as const };
  const rev = has && m && p && p.revenue > 0 ? pctChange(m.revenue, p.revenue) : null;
  return [
    { id: "revenue", label: CHECK_LABEL.revenue, state: st.revenue, detail: rev == null ? "No two weeks to compare yet" : `${rev >= 0 ? "Up" : "Down"} ${Math.abs(rev * 100).toFixed(0)}%` },
    { id: "limit", label: CHECK_LABEL.limit, state: st.limit, detail: !has || !m ? "No data" : limit == null ? "No limit set" : !m.newCustomers ? "No new customers counted" : `${money(m.ncpa)} against a limit of ${money(limit)}` },
    { id: "profit", label: CHECK_LABEL.profit, state: st.profit, detail: !has || !m ? "No data" : `${money(m.contributionMargin)}, ${(m.contributionMarginPct * 100).toFixed(0)}% of revenue` },
    { id: "margin", label: CHECK_LABEL.margin, state: offers.length === 0 ? "na" : offers.every((o) => o.passesRule) ? "hit" : "miss", detail: offers.length === 0 ? "No offers entered" : `${offers.filter((o) => o.passesRule).length} of ${offers.length} offers pass` },
  ];
}

export interface Streak extends Check {
  /** Weeks in a row this check has been hit, ending with the latest week. Null when it cannot be counted. */
  weeks: number | null;
  /** Verdict for each of the last weeks, oldest first. Empty for the check that has no weekly history. */
  trail: { weekStart: string; state: CheckState }[];
}

/**
 * How many weeks running each check has been hit. Past weeks are judged against today's limit,
 * because the limit a brand had on an earlier date is not kept. The 85% rule is about the offers as
 * they are set up now, so it has a verdict but no run of weeks.
 */
export function streaks(s: TenantSnapshot): Streak[] {
  const now = weeklyChecks(s);
  const limit = s.ue.blended?.allowableCac ?? null;
  const weeks = s.history.map((w, i) => {
    const before = s.history[i - 1];
    // Only the week directly before counts as "last week"; a gap in the data is not a comparison.
    const prev = before && day(before.end, 1) === w.start ? before.metrics : null;
    return { weekStart: w.start, states: weekStates(w.metrics, prev, limit) };
  });
  return now.map((c) => {
    if (c.id === "margin") return { ...c, weeks: null, trail: [] };
    const id = c.id;
    const trail = weeks.map((w) => ({ weekStart: w.weekStart, state: w.states[id] }));
    let run = 0;
    for (let i = trail.length - 1; i >= 0 && trail[i].state === "hit"; i--) run++;
    return { ...c, weeks: c.state === "na" ? null : run, trail: trail.slice(-8) };
  });
}

// ---------- Call prep ----------

export interface Change { label: string; from: string; to: string; pct: number; good: boolean | null; sentence: string }
export interface Commitment { text: string; dueOn: string | null; overdue: boolean }
export interface CallPrep {
  /** What the latest week is being compared with, in words. */
  since: string;
  changes: Change[];
  agenda: string[];
}

const METRICS: { key: keyof WbrMetrics; label: string; better: "up" | "down" | null; fmt: (n: number) => string }[] = [
  { key: "revenue", label: "Revenue", better: "up", fmt: money },
  { key: "newCustomers", label: "New customers", better: "up", fmt: (n) => Math.round(n).toLocaleString() },
  { key: "ncpa", label: "Cost per new customer", better: "down", fmt: money },
  { key: "contributionMargin", label: "Left after ads", better: "up", fmt: money },
  { key: "aov", label: "Average order", better: "up", fmt: money },
  { key: "adSpend", label: "Ad spend", better: null, fmt: money },
  { key: "blendedRoas", label: "Return on ad spend", better: "up", fmt: (n) => `${n.toFixed(2)}×` },
  { key: "refundRate", label: "Refund rate", better: "down", fmt: (n) => `${(n * 100).toFixed(1)}%` },
];

const fmtDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Builds the prep for the next call from numbers alone: what moved most since the last call, and
 * what that and the open commitments suggest talking about. No wording is generated by a model, so
 * the same inputs always give the same prep and every line can be traced to a figure.
 */
export function buildCallPrep({ s, lastCallAt, mine, theirs }: { s: TenantSnapshot; lastCallAt: string | null; mine: Commitment[]; theirs: Commitment[] }): CallPrep {
  const h = s.history;
  const latest = h[h.length - 1] ?? null;
  let base: (typeof h)[number] | null = null;
  let since = "";
  if (latest && h.length >= 2) {
    const callDay = lastCallAt?.slice(0, 10) ?? null;
    const atCall = callDay ? [...h].reverse().find((w) => w.start <= callDay && w.start !== latest.start) ?? null : null;
    if (atCall) {
      base = atCall;
      since = `Week of ${fmtDay(latest.start)} against the week of your last call, ${fmtDay(atCall.start)}`;
    } else {
      base = h[Math.max(0, h.length - 5)];
      if (base.start === latest.start) base = null;
      since = base ? `Week of ${fmtDay(latest.start)} against the week of ${fmtDay(base.start)}${callDay ? ", the earliest week on file" : ", four weeks earlier, as no call is on record yet"}` : "";
    }
  }

  const changes: Change[] = [];
  if (latest && base) {
    for (const d of METRICS) {
      const a = Number(base.metrics[d.key]);
      const b = Number(latest.metrics[d.key]);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a === 0 || (d.key === "contributionMargin" && a < 0)) continue;
      const pct = (b - a) / Math.abs(a);
      if (Math.abs(pct) < 0.03) continue;
      const up = pct > 0;
      const good = d.better == null ? null : (d.better === "up") === up;
      changes.push({ label: d.label, from: d.fmt(a), to: d.fmt(b), pct, good, sentence: `${d.label} ${up ? "rose" : "fell"} ${Math.abs(pct * 100).toFixed(0)}%, from ${d.fmt(a)} to ${d.fmt(b)}` });
    }
    changes.sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct));
  }
  const top = changes.slice(0, 3);

  const agenda: string[] = [];
  const checks = weeklyChecks(s);
  const m = s.week.metrics;
  const limit = s.ue.blended?.allowableCac ?? null;
  const byId = (id: CheckId) => checks.find((c) => c.id === id)!;
  if (byId("limit").state === "miss" && limit != null) agenda.push(`Cost per new customer is ${money(m.ncpa)} against a limit of ${money(limit)}: which ads to cut and what to test next`);
  if (byId("profit").state === "miss") agenda.push(`Last week lost ${money(Math.abs(m.contributionMargin))} after ads: where to pull spend back`);
  const overdue = mine.filter((c) => c.overdue);
  if (overdue.length) agenda.push(`${overdue.length} overdue commitment${overdue.length === 1 ? "" : "s"}, starting with "${overdue[0].text.slice(0, 80)}": finish, re-date or drop`);
  const worst = top.find((c) => c.good === false && !(c.label === "Cost per new customer" && byId("limit").state === "miss"));
  if (worst) agenda.push(`${worst.sentence}: what caused it`);
  for (const f of s.flags.filter((f) => f.severity === "red" && (f.code === "stockout" || f.code === "sync_failed" || f.code === "chargeback_rate")).slice(0, 1)) agenda.push(f.message);
  if (byId("margin").state === "miss") agenda.push(`Only ${byId("margin").detail} the 85% rule: price, bundle or landed cost`);
  const lateTeam = theirs.filter((c) => c.overdue);
  if (lateTeam.length) agenda.push(`${lateTeam.length} item${lateTeam.length === 1 ? "" : "s"} the coaching team owes ${lateTeam.length === 1 ? "is" : "are"} overdue`);
  const best = top.find((c) => c.good === true);
  if (agenda.length < 3 && best) agenda.push(`${best.sentence}: how to press it further`);
  if (agenda.length === 0) agenda.push(s.daily.length ? "Nothing is off track. Use the call for the next step on the roadmap" : "No store data yet: connect Shopify so the next call starts from real numbers");

  return { since, changes: top, agenda: agenda.slice(0, 4) };
}
