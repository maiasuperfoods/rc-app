import Link from "next/link";
import type { ForecastResult } from "@/lib/calc/forecast";
import { STATUS, type SpendStatus, type Tracker } from "@/lib/calc/spend-tracker";

const CALL: Record<SpendStatus, { word: string; tone: string; lead: (t: string) => string }> = {
  scaling: { word: "Push", tone: "text-good", lead: (t) => `Push past ${t} today. The return is holding above target.` },
  "on-track": { word: "Hold", tone: "text-good", lead: (t) => `Spend ${t} today. You are on plan and the return is holding.` },
  under: { word: "Spend up", tone: "text-warn", lead: (t) => `Bring spend up to ${t} today. The return is there and the plan counts on this money going out.` },
  "fix-roas": { word: "Hold", tone: "text-warn", lead: (t) => `Hold at ${t} today. Fix the return before you add budget.` },
  "cut-back": { word: "Pull back", tone: "text-bad", lead: (t) => `Pull back to ${t} today. Spend is running ahead of what it earns.` },
  none: { word: "Spend to plan", tone: "text-ink", lead: (t) => `Your forecast says to spend ${t} today.` },
};

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", day: "numeric", month: "short" });

/**
 * The one decision this page exists for, said first: what to spend today and whether to push, hold
 * or pull back. The verdict is the last seven days' verdict from the tracker below, so the headline
 * and the table can never disagree.
 */
export function TodayCall({ tracker, result, today, currency }: { tracker: Tracker; result: ForecastResult; today: string; currency: string }) {
  const c = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "";
  const money = (n: number) => `${c}${Math.round(n).toLocaleString()}`;
  const row = tracker.rows.find((r) => r.isToday);
  const target = row?.total.targetSpend ?? 0;
  const s = tracker.last7;
  const call = CALL[s.days > 0 ? s.status : "none"];
  const inPlan = today >= tracker.modelStart && today <= tracker.modelEnd;
  const yesterday = new Date(new Date(`${today}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10);
  const yRow = tracker.rows.find((r) => r.date === yesterday);

  // What the plan asks for over the next five weeks, as a daily figure across all lines.
  const idx = result.weeks.findIndex((w) => today >= w.start && today <= w.end);
  const ahead = idx < 0 ? [] : result.weeks.slice(idx, idx + 5).map((w, i) => ({
    label: i === 0 ? `Now, to ${utc(w.end)}` : `Week of ${utc(w.start)}`,
    daily: result.lines.reduce((a, l) => a + (l.weeks[w.idx - 1]?.spend ?? 0), 0) / Math.max(1, w.activeDays),
  }));
  // The last seven days up to yesterday, newest first, for the phone list.
  const recent = tracker.rows.filter((r) => r.date < today && r.date >= tracker.modelStart).slice(-7).reverse();
  const ramp = ahead.length > 1 ? ahead[ahead.length - 1].daily - ahead[0].daily : 0;

  return (
    <div className="space-y-4 mb-4">
      <header className="max-w-3xl">
        <div className="label text-gold-soft">Daily spend · {new Date(`${today}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })} · targets come from your forecast</div>
        <h1 className="display text-3xl leading-9 md:text-4xl md:leading-[2.75rem] mt-2">{inPlan ? call.lead(money(target)) : "Today is outside your forecast. Extend the plan to get a target."}</h1>
        <p className="text-dim text-sm mt-2">Your forecast sets what to spend each day. This page tells you, each morning, whether to push, hold or pull back. <Link href="/forecast" className="text-gold-soft underline underline-offset-2">Open the forecast</Link></p>
      </header>

      {inPlan && (
        <section className="card grid md:grid-cols-[15rem_1fr] divide-y md:divide-y-0 md:divide-x divide-line" aria-label="Today's call">
          <div className="p-5">
            <div className="label">Today&apos;s call</div>
            <div className={`text-2xl font-bold mt-1 ${call.tone}`}>{call.word}</div>
            <div className="text-3xl font-bold tabular-nums text-ink mt-2">{money(target)}</div>
            <div className="text-xs text-mute mt-1">is what your forecast says to spend today</div>
            {tracker.lines.length > 1 && row && (
              <dl className="mt-3 pt-3 border-t border-line space-y-1 text-sm">
                {tracker.lines.map((l) => (
                  <div key={l.id} className="flex justify-between gap-3"><dt className="text-dim truncate">{l.name}</dt><dd className="tabular-nums text-ink">{money(row.cells[l.id]?.targetSpend ?? 0)}</dd></div>
                ))}
              </dl>
            )}
          </div>
          <div className="p-5 text-sm text-dim space-y-3">
            {s.days > 0 && s.actualSpend != null ? (
              <p>
                Over the last {s.days} day{s.days === 1 ? "" : "s"} entered you spent <span className="text-ink tabular-nums">{money(s.actualSpend)}</span> against a plan of <span className="text-ink tabular-nums">{money(s.targetSpend)}</span>
                {s.spendVsTarget != null && <> ({s.spendVsTarget >= 0 ? "+" : "−"}{Math.abs(s.spendVsTarget * 100).toFixed(0)}%)</>}
                {s.actualRoas != null ? <>, and each dollar brought back <span className={`tabular-nums ${s.actualRoas >= s.blendedTargetRoas ? "text-good" : "text-bad"}`}>{c}{s.actualRoas.toFixed(2)}</span> from new customers against the <span className="text-ink tabular-nums">{c}{s.blendedTargetRoas.toFixed(2)}</span> you hold yourself to.</> : "."}
                {s.ncRevenueVsTarget != null && Math.abs(s.ncRevenueVsTarget) >= 1 && <> That is <span className={s.ncRevenueVsTarget >= 0 ? "text-good" : "text-bad"}>{money(Math.abs(s.ncRevenueVsTarget))} {s.ncRevenueVsTarget >= 0 ? "more" : "less"}</span> new-customer revenue than the target would have produced.</>}
              </p>
            ) : (
              <p>Nothing has been entered yet, so there is no verdict. Enter yesterday below and this turns into push, hold or pull back.</p>
            )}
            {yRow && !yRow.hasActuals && yesterday >= tracker.modelStart && <p className="rounded-lg bg-gold-dim text-ink px-3 py-2">Yesterday, {utc(yesterday)}, is not entered yet. <a href={`#day-${yesterday}`} className="underline underline-offset-2">Enter it below</a> and today&apos;s call uses it.</p>}
            {(s.status === "fix-roas" || s.status === "cut-back") && <p>The fastest fix is turning off the ads that are losing. <Link href="/creative" className="text-gold-soft underline underline-offset-2">See them on the creative board</Link></p>}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="md:hidden card divide-y divide-line" aria-label="Recent days">
          <div className="px-4 py-3 label">Recent days</div>
          {recent.map((r) => {
            const st = STATUS[r.total.status];
            return (
              <a key={r.date} href={`#day-${r.date}`} className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-ink">{r.weekday} {r.label}</span>
                  <span className="block text-sm text-mute tabular-nums">
                    {r.total.actualSpend != null ? `${money(r.total.actualSpend)} of ${money(r.total.targetSpend)}` : `Plan ${money(r.total.targetSpend)}`}
                    {r.total.actualRoas != null ? ` · ${r.total.actualRoas.toFixed(1)}×` : ""}
                  </span>
                </span>
                <span className={`pill ${st.tone === "good" ? "pill-good" : st.tone === "warn" ? "pill-warn" : st.tone === "bad" ? "pill-bad" : "pill-mute"} shrink-0`}>{r.hasActuals ? st.short : "Not entered"}</span>
              </a>
            );
          })}
          <div className="px-4 py-3 text-xs text-mute">Tap a day to enter or change it in the table below.</div>
        </section>
      )}

      {ahead.length > 1 && (
        <section className="card p-5" aria-label="What your forecast asks for next">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <div className="text-sm font-semibold text-ink">What your forecast asks for next</div>
            <div className="text-xs text-mute">Change the plan and these targets change with it</div>
          </div>
          <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {ahead.map((a, i) => (
              <li key={a.label} className={`rounded-lg border p-3 ${i === 0 ? "border-gold/60 bg-gold-dim" : "border-line"}`}>
                <div className="text-xs text-mute">{a.label}</div>
                <div className="text-lg font-bold tabular-nums text-ink mt-0.5">{money(a.daily)}</div>
                <div className="text-xs text-mute">a day</div>
              </li>
            ))}
          </ol>
          <p className="text-sm text-dim mt-3">
            {Math.abs(ramp) < 1 ? "The plan holds daily spend flat over these weeks." : `The plan ${ramp > 0 ? "ramps you up" : "brings you down"} by ${money(Math.abs(ramp))} a day over these weeks.`}{" "}
            <Link href="/forecast" className="text-gold-soft underline underline-offset-2">Change the ramp</Link>
          </p>
        </section>
      )}
    </div>
  );
}
