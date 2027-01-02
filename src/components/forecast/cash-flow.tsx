"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ForecastInputs, ForecastResult } from "@/lib/calc/forecast";

const BAR_H = 132;

interface Col { key: string; label: string; sub: string; inn: number; ads: number; stock: number; other: number; net: number; cash: number; low: number }

const short = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1000 ? `${(a / 1000).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, "")}K` : Math.round(a).toString();
  return `${n < 0 ? "−" : ""}$${s}`;
};
const full = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString()}`;
const utc = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", ...o });

/**
 * Cash flow you move through sideways: months or weeks as columns, one bar of closing cash above
 * each, and six rows under it. Drag, swipe, use the arrows, or focus the table and press the arrow
 * keys. The row labels stay put while the periods slide under them.
 */
export function CashFlowView({ res, inp }: { res: ForecastResult; inp: ForecastInputs }) {
  const [unit, setUnit] = useState<"months" | "weeks">("months");
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [flash, setFlash] = useState<number | null>(null);
  // On a phone the label column and the periods are narrower, so two or three periods fit.
  const [compact, setCompact] = useState(false);
  // On a phone each period is a card you swipe between; on a wider screen it is a column in a table.
  const CARD = 264; // width of one period card on a phone, px
  const COL = compact ? CARD + 12 : 116; // distance from one period to the next, px
  const LABEL = compact ? 0 : 168; // width of the row-label column that stays put, px

  const cols = useMemo<Col[]>(() => {
    if (unit === "weeks") {
      return res.cash.map((c, i) => {
        const w = res.weeks[i];
        return { key: w.start, label: utc(w.start, { day: "numeric", month: "short" }), sub: w.isoLabel, inn: c.payouts + c.cashback, ads: -c.adPaid, stock: -(c.inventory + c.committed), other: -(c.fulfillment + c.fixedOpex + c.variableOpex), net: c.net, cash: c.closing, low: c.closing };
      });
    }
    return res.months.map((m) => ({ key: m.month, label: utc(`${m.month}-01`, { month: "short", year: "numeric" }), sub: `${m.days} days`, inn: m.payouts + m.cashback, ads: -m.adPaid, stock: -(m.inventory + m.committed), other: -(m.fulfillment + m.cashOpex), net: m.netCash, cash: m.cashEnd, low: m.lowestCash }));
  }, [unit, res]);

  const lowIdx = useMemo(() => cols.reduce((b, c, i) => (c.low < cols[b].low ? i : b), 0), [cols]);
  const top = Math.max(inp.cashBuffer, ...cols.map((c) => c.cash), 1);
  const bottom = Math.min(0, ...cols.map((c) => c.cash));
  const span = top - bottom || 1;
  const y = (v: number) => ((top - v) / span) * BAR_H;

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el || !cols.length) return;
    setCompact(window.innerWidth < 640);
    const visible = Math.max(1, Math.floor((el.clientWidth - LABEL) / COL));
    // Scrolled fully right, the last period is the one in full view, so count back from it.
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    const first = atEnd ? Math.max(0, cols.length - visible) : Math.min(cols.length - 1, Math.max(0, Math.round(el.scrollLeft / COL)));
    setRange([first, Math.min(cols.length - 1, first + visible - 1)]);
  }, [cols.length, COL, LABEL]);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = 0;
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, unit]);

  const go = (i: number) => scroller.current?.scrollTo({ left: Math.max(0, i) * COL, behavior: "smooth" });
  const page = (dir: 1 | -1) => go(range[0] + dir * Math.max(1, range[1] - range[0]));
  const jumpLow = () => {
    go(Math.max(0, lowIdx - 1));
    setFlash(lowIdx);
    setTimeout(() => setFlash(null), 2200);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(range[0] + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(range[0] - 1); }
    else if (e.key === "Home") { e.preventDefault(); go(0); }
    else if (e.key === "End") { e.preventDefault(); go(cols.length); }
  };
  // Mouse drag. Touch already scrolls natively, so only a mouse pointer is handled here.
  const down = (e: React.PointerEvent) => { if (e.pointerType === "mouse" && scroller.current) drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false }; };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !scroller.current) return;
    if (Math.abs(e.clientX - d.x) > 3) d.moved = true;
    scroller.current.scrollLeft = d.left - (e.clientX - d.x);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) go(Math.round((scroller.current?.scrollLeft ?? 0) / COL));
  };

  if (!cols.length) return null;
  const weekLow = res.cash.reduce((b, c, i) => (c.closing < res.cash[b].closing ? i : b), 0);
  const lowest = res.cash[weekLow].closing;
  const under = res.cash.filter((c) => c.closing < inp.cashBuffer).length;
  const lowWhen = utc(res.weeks[weekLow].start, { day: "numeric", month: "short", year: "numeric" });
  const end = res.cash[res.cash.length - 1].closing;
  const stockTotal = res.cash.reduce((a, c) => a + c.inventory + c.committed, 0);
  const headline = lowest < 0 ? `Cash runs out in the week of ${lowWhen}` : under > 0 ? `Cash drops to ${short(lowest)} in the week of ${lowWhen}, under your ${short(inp.cashBuffer)} buffer` : `Cash stays above your ${short(inp.cashBuffer)} buffer for the whole plan`;
  const rows: { label: string; pick: (c: Col) => number; strong?: boolean; tone?: (c: Col) => string }[] = [
    { label: "Money in", pick: (c) => c.inn },
    { label: "Ad spend", pick: (c) => c.ads },
    { label: "Stock orders", pick: (c) => c.stock },
    { label: "Everything else", pick: (c) => c.other },
    { label: "Net", pick: (c) => c.net, strong: true, tone: (c) => (c.net < 0 ? "text-bad" : "text-good") },
    { label: "Cash at the end", pick: (c) => c.cash, strong: true, tone: (c) => (c.cash < 0 ? "text-bad" : c.cash < inp.cashBuffer ? "text-warn" : "text-ink") },
    ...(unit === "months" ? [{ label: "Lowest point inside", pick: (c: Col) => c.low, tone: (c: Col) => (c.low < inp.cashBuffer ? "text-bad" : "text-dim") }] : []),
  ];
  const first = cols[range[0]], last = cols[range[1]];

  return (
    <div className="space-y-3">
      <header>
        <div className="label text-gold-soft">Cash flow · {utc(res.weeks[0].start, { day: "numeric", month: "short", year: "numeric" })} to {utc(res.weeks[res.weeks.length - 1].end, { day: "numeric", month: "short", year: "numeric" })}</div>
        <h2 className="display text-2xl leading-8 md:text-3xl md:leading-9 mt-1.5">{headline}</h2>
        <p className="text-sm text-dim mt-1">{under > 0 ? `${under} of ${res.cash.length} weeks are under the buffer. ` : ""}These are plan figures from your inputs, not bank balances.</p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-line-strong overflow-hidden" role="group" aria-label="Show by">
          {(["months", "weeks"] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`px-3.5 py-1.5 text-sm ${unit === u ? "bg-gold-dim text-ink font-medium" : "bg-panel text-dim hover:text-ink"}`}>
              {u === "months" ? "Months" : "Weeks"}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost" onClick={jumpLow}>Jump to the lowest point</button>
        <div className="flex-1" />
        <span className="text-xs text-mute tabular-nums" aria-live="polite">{first && last ? (first.key === last.key ? first.label : `${first.label} to ${last.label}`) : ""} · {cols.length} {unit}</span>
        <button type="button" className="btn btn-ghost px-3" onClick={() => page(-1)} disabled={range[0] === 0} aria-label={`Earlier ${unit}`}>←</button>
        <button type="button" className="btn btn-ghost px-3" onClick={() => page(1)} disabled={range[1] >= cols.length - 1} aria-label={`Later ${unit}`}>→</button>
      </div>

      {compact && (
        <div
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label={`Cash flow by ${unit === "months" ? "month" : "week"}. Swipe sideways for more.`}
          className="flex gap-3 overflow-x-auto overscroll-x-contain -mx-4 px-4 pb-1 focus-visible:outline-2 focus-visible:outline-gold"
          style={{ scrollSnapType: "x mandatory", scrollPaddingLeft: 16 }}
          onScroll={measure}
          onKeyDown={onKey}
        >
          {cols.map((c, i) => (
            <article key={c.key} data-col={i} className={`card shrink-0 p-4 transition-colors duration-500 ${flash === i ? "border-gold bg-gold-dim" : i === lowIdx ? "border-bad/50" : ""}`} style={{ width: CARD, scrollSnapAlign: "start" }}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-ink font-semibold">{c.label}</h3>
                <span className={`text-xs ${i === lowIdx ? "text-bad" : "text-mute"}`}>{i === lowIdx ? "Lowest point" : c.sub}</span>
              </div>
              <div className="relative h-2 rounded-full bg-hover mt-3" aria-hidden>
                <div className={`absolute inset-y-0 left-0 rounded-full ${c.cash < inp.cashBuffer ? "bg-bad" : "bg-gold"}`} style={{ width: `${Math.max(2, Math.min(100, (Math.max(0, c.cash) / top) * 100))}%` }} />
                <div className="absolute -inset-y-1 border-l border-dashed border-ink/60" style={{ left: `${Math.min(100, (inp.cashBuffer / top) * 100)}%` }} />
              </div>
              <dl className="mt-3 divide-y divide-line">
                {rows.map((r) => (
                  <div key={r.label} className="flex items-baseline justify-between gap-3 py-2">
                    <dt className={r.strong ? "text-ink font-medium" : "text-dim"}>{r.label}</dt>
                    <dd className={`tabular-nums ${r.strong ? "font-semibold" : ""} ${r.tone ? r.tone(c) : "text-ink"}`}>{short(r.pick(c))}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      )}

      <div className={`card overflow-hidden ${compact ? "hidden" : ""}`}>
        <div
          ref={compact ? undefined : scroller}
          tabIndex={0}
          role="region"
          aria-label={`Cash flow by ${unit === "months" ? "month" : "week"}. Use the left and right arrow keys to move.`}
          className="overflow-x-auto overscroll-x-contain cursor-grab active:cursor-grabbing select-none focus-visible:outline-2 focus-visible:outline-gold"
          style={{ scrollSnapType: "x proximity", scrollPaddingLeft: LABEL }}
          onScroll={measure}
          onKeyDown={onKey}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
        >
          <table className="border-separate border-spacing-0 text-sm" style={{ width: LABEL + cols.length * COL, tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: LABEL }} />
              {cols.map((c) => <col key={c.key} style={{ width: COL }} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="sticky left-0 z-20 bg-panel border-r border-line align-bottom text-left px-3 sm:px-4 pb-2 font-normal">
                  <span className="block text-xs text-mute">{compact ? "Cash at the end" : "Bars: cash at the end"}</span>
                  <span className="block text-xs text-mute">{compact ? `Dashed: ${short(inp.cashBuffer)} buffer` : `Dashed: your ${short(inp.cashBuffer)} buffer`}</span>
                </th>
                {cols.map((c, i) => {
                  const zero = y(0), v = y(c.cash);
                  const isLow = i === lowIdx;
                  return (
                    <th key={c.key} className={`p-0 font-normal align-bottom transition-colors duration-500 ${flash === i ? "bg-gold-dim" : ""}`} style={{ scrollSnapAlign: "start" }}>
                      <div className="relative mx-auto" style={{ height: BAR_H + 22, width: COL }} aria-hidden>
                        <div className="absolute inset-x-0 border-t border-dashed border-mute" style={{ top: 22 + y(inp.cashBuffer) }} />
                        <div className={`absolute left-1/2 -translate-x-1/2 w-11 rounded-t-sm ${c.cash < 0 ? "bg-bad rounded-b-sm rounded-t-none" : c.cash < inp.cashBuffer ? "bg-bad/70" : "bg-gold"}`} style={{ top: 22 + Math.min(zero, v), height: Math.max(2, Math.abs(zero - v)) }} />
                        <div className={`absolute inset-x-0 text-center text-[11px] tabular-nums ${c.cash < inp.cashBuffer ? "text-bad" : "text-dim"}`} style={{ top: 22 + Math.min(zero, v) - 17 }}>{short(c.cash)}</div>
                      </div>
                      <div className={`border-t border-line px-2 py-2 text-right ${isLow ? "bg-bad-dim" : ""}`}>
                        <div className="text-ink font-medium whitespace-nowrap">{c.label}</div>
                        <div className="text-[11px] text-mute">{isLow ? "lowest point" : c.sub}</div>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className={`sticky left-0 z-10 bg-panel border-r border-t border-line text-left px-3 sm:px-4 py-2.5 font-normal ${r.strong ? "text-ink font-medium" : "text-dim"}`}>{r.label}</th>
                  {cols.map((c, i) => (
                    <td key={c.key} title={full(r.pick(c))} className={`border-t border-line px-2 py-2.5 text-right tabular-nums whitespace-nowrap transition-colors duration-500 ${flash === i ? "bg-gold-dim" : ""} ${r.strong ? "font-medium" : ""} ${r.tone ? r.tone(c) : "text-dim"}`}>
                      {short(r.pick(c))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="card p-4"><div className="label">Lowest cash in the plan</div><div className={`text-2xl font-bold mt-1 tabular-nums ${lowest < inp.cashBuffer ? "text-bad" : "text-ink"}`}>{short(lowest)}</div><div className="text-xs text-mute mt-1">Week of {lowWhen}</div></div>
        <div className="card p-4"><div className="label">Cash at the end of the plan</div><div className="text-2xl font-bold mt-1 tabular-nums text-ink">{short(end)}</div><div className="text-xs text-mute mt-1">Started at {short(inp.cashOnHand)}</div></div>
        <div className="card p-4"><div className="label">Stock orders in the plan</div><div className="text-2xl font-bold mt-1 tabular-nums text-ink">{short(stockTotal)}</div><div className="text-xs text-mute mt-1">New orders plus committed supplier balances</div></div>
      </div>
      <p className="text-xs text-mute">{compact ? "Swipe sideways for the next period, or use the arrows." : "Drag or swipe the table sideways, use the arrows, or tab into it and use the arrow keys. Hover a figure for the exact amount."} Money in is payouts received plus card cashback; everything else is fulfilment and running costs.</p>
    </div>
  );
}
