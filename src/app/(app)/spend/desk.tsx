"use client";

import { useMemo, useState, useTransition } from "react";
import { Card, Pill } from "@/components/ui";
import { Sparkles, Check, X, Loader2, ArrowRight } from "lucide-react";
import { STATUS, type Cell, type Tracker, type TrackerSummary } from "@/lib/calc/spend-tracker";
import type { SpendActual, SpendState } from "@/lib/types";
import type { Proposal } from "@/lib/spend-copilot";
import { applyCopilotOps, askCopilot, saveSpendActuals, saveSpendSettings } from "./actions";

type StoreDay = { spend: number | null; ncRevenue: number | null };
type Entry = { spend: string; ncRevenue: string };

const money = (n: number | null | undefined, c = "$") => (n == null || !Number.isFinite(n) ? "—" : `${c}${Math.round(n).toLocaleString()}`);
const x2 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : `${n.toFixed(2)}×`);
const signedPct = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : `${n >= 0 ? "+" : ""}${(n * 100).toFixed(0)}%`);
const num = (s: string): number | null => {
  const v = Number(s.replace(/[^0-9.-]/g, ""));
  return s.trim() === "" || !Number.isFinite(v) ? null : v;
};

const toneBg = { good: "bg-good-dim", warn: "bg-warn-dim", bad: "bg-bad-dim", mute: "" } as const;

export function SpendDesk({
  tracker,
  store,
  state: state0,
  today,
  canEdit,
  hasAi,
  currency,
}: {
  tracker: Tracker;
  store: Record<string, StoreDay>;
  state: SpendState;
  today: string;
  canEdit: boolean;
  hasAi: boolean;
  currency: string;
}) {
  const c = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "";
  const [shown, setShown] = useState<string[]>(tracker.lines.map((l) => l.id));
  const lines = tracker.lines.filter((l) => shown.includes(l.id));
  const single = tracker.lines.length === 1;

  return (
    <div className="space-y-4">
      {hasAi && canEdit && <Copilot />}

      <div className="grid gap-3 md:grid-cols-2">
        <SummaryCard s={tracker.last7} tracker={tracker} c={c} />
        <SummaryCard s={tracker.mtd} tracker={tracker} c={c} />
      </div>

      <Settings tracker={tracker} state0={state0} canEdit={canEdit} />

      {tracker.lines.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-mute">Show:</span>
          {tracker.lines.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={shown.includes(l.id)}
              className={`btn ${shown.includes(l.id) ? "btn-secondary" : "btn-ghost"}`}
              onClick={() =>
                setShown((s) => {
                  const next = s.includes(l.id) ? s.filter((x) => x !== l.id) : [...s, l.id];
                  // Hiding the last visible line would leave an empty table, so that click does nothing.
                  return next.length ? tracker.lines.map((x) => x.id).filter((x) => next.includes(x)) : s;
                })
              }
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      <TrackerTable tracker={tracker} lines={lines} store={store} today={today} canEdit={canEdit} single={single} c={c} />

      <Legend />
    </div>
  );
}

// ---- copilot ---------------------------------------------------------------

function Copilot() {
  const [input, setInput] = useState("");
  const [log, setLog] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [applied, setApplied] = useState<string[] | null>(null);
  const [busy, start] = useTransition();

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    setInput("");
    setApplied(null);
    setProposals([]);
    const history = log.slice(-6);
    setLog((l) => [...l, { role: "user", content: text }]);
    start(async () => {
      const res = await askCopilot(text, history);
      setLog((l) => [...l, { role: "assistant", content: res.text || "Done." }]);
      setProposals(res.proposals);
    });
  };

  const apply = () => {
    if (!proposals.length || busy) return;
    start(async () => {
      const res = await applyCopilotOps(proposals.map((p) => p.op));
      setApplied(res.applied);
      setProposals([]);
    });
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={15} strokeWidth={1.75} className="text-gold" />
          Talk to your plan
        </span>
      }
      hint="Ask for a change in your own words. Nothing moves until you say apply."
    >
      <div className="space-y-3">
        {log.length > 0 && (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {log.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-sm text-dim" : "text-sm text-ink whitespace-pre-wrap"}>
                {m.role === "user" ? <span className="text-mute">You: </span> : null}
                {m.content}
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-mute">
                <Loader2 size={14} className="animate-spin" /> Working through your numbers…
              </div>
            )}
          </div>
        )}

        {proposals.length > 0 && (
          <div className="rounded-lg border border-gold bg-gold-dim p-3 space-y-2">
            <div className="label">Proposed changes</div>
            <ul className="space-y-1.5">
              {proposals.map((p, i) => (
                <li key={i} className="text-sm text-ink flex gap-2">
                  <ArrowRight size={14} className="mt-1 shrink-0 text-gold" />
                  {p.summary}
                </li>
              ))}
            </ul>
            <div className="flex gap-2 pt-1">
              <button className="btn btn-primary" onClick={apply} disabled={busy}>
                <Check size={14} /> Apply {proposals.length === 1 ? "this change" : `all ${proposals.length}`}
              </button>
              <button className="btn btn-ghost" onClick={() => setProposals([])} disabled={busy}>
                <X size={14} /> Discard
              </button>
            </div>
          </div>
        )}

        {applied && applied.length > 0 && (
          <div className="rounded-lg border border-line bg-good-dim p-3 text-sm text-ink">
            <div className="label mb-1">Applied to your forecast</div>
            {applied.map((a, i) => (
              <div key={i}>{a}</div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex gap-2"
        >
          <input
            className="input flex-1"
            placeholder="Hold the main line at $2,000 a day until the 20th…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            aria-label="Ask the spend copilot"
          />
          <button className="btn btn-secondary" type="submit" disabled={busy || !input.trim()}>
            Ask
          </button>
        </form>

        {log.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {["Am I overspending this week?", "Get me to $3,000 a day by the end of the month", "My NC-ROAS target is too low — hold me to 1.1", "Pull spend back to plan until ROAS recovers"].map((s) => (
              <button key={s} type="button" className="btn btn-ghost text-xs" onClick={() => send(s)} disabled={busy}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

// ---- summaries -------------------------------------------------------------

function SummaryCard({ s, tracker, c }: { s: TrackerSummary; tracker: Tracker; c: string }) {
  const st = STATUS[s.status];
  return (
    <Card
      title={s.label}
      hint={s.days ? `${s.days} day${s.days === 1 ? "" : "s"} entered${s.to ? `, to ${new Date(`${s.to}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", month: "short", day: "numeric" })}` : ""}` : "Nothing entered yet"}
      actions={<Pill tone={st.tone}>{st.short}</Pill>}
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Figure label="Target spend" value={money(s.targetSpend, c)} />
        <Figure label="Actual spend" value={money(s.actualSpend, c)} sub={signedPct(s.spendVsTarget)} subTone={s.spendVsTarget == null ? "mute" : "dim"} />
        <Figure label="NC-ROAS" value={x2(s.actualRoas)} sub={`target ${x2(s.blendedTargetRoas)}`} subTone="mute" />
        <Figure
          label="NC revenue vs target"
          value={s.ncRevenueVsTarget == null ? "—" : `${s.ncRevenueVsTarget >= 0 ? "+" : "−"}${money(Math.abs(s.ncRevenueVsTarget), c)}`}
          tone={s.ncRevenueVsTarget == null ? undefined : s.ncRevenueVsTarget >= 0 ? "good" : "bad"}
        />
      </div>
      <p className="text-xs text-mute mt-3">{st.help}</p>
      {tracker.latestActual == null && <p className="text-xs text-mute mt-1">Enter yesterday below and these fill in.</p>}
    </Card>
  );
}

function Figure({ label, value, sub, tone, subTone = "mute" }: { label: string; value: string; sub?: string; tone?: "good" | "bad"; subTone?: "mute" | "dim" }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className={`text-lg tabular-nums ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-ink"}`}>{value}</div>
      {sub && <div className={`text-xs tabular-nums ${subTone === "dim" ? "text-dim" : "text-mute"}`}>{sub}</div>}
    </div>
  );
}

// ---- settings --------------------------------------------------------------

function Settings({ tracker, state0, canEdit }: { tracker: Tracker; state0: SpendState; canEdit: boolean }) {
  const [state, setState] = useState<SpendState>(state0);
  const [busy, start] = useTransition();
  const save = (next: SpendState) => {
    setState(next);
    if (canEdit) start(async () => void (await saveSpendSettings(next)));
  };

  return (
    <Card title="Targets" hint="Target spend always comes from your forecast. The NC-ROAS you hold yourself to is yours to set — leave it blank to use the number your forecast assumes.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tracker.lines.map((l) => {
          const own = state.targetRoas?.[l.id];
          return (
            <div key={l.id} className={`rounded-lg border p-3 ${own != null ? "border-gold bg-gold-dim" : "border-line"}`}>
              <div className="text-sm font-semibold text-ink truncate">{l.name}</div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  className={`input w-24 text-right tabular-nums ${own != null ? "font-semibold border-gold" : "text-dim"}`}
                  type="number"
                  step={0.01}
                  min={0}
                  disabled={!canEdit}
                  aria-label={`Target NC-ROAS for ${l.name}`}
                  placeholder={l.modelRoas.toFixed(2)}
                  value={own ?? ""}
                  onChange={(e) => {
                    const v = num(e.target.value);
                    const targetRoas = { ...state.targetRoas };
                    if (v == null || v <= 0) delete targetRoas[l.id];
                    else targetRoas[l.id] = v;
                    save({ ...state, targetRoas });
                  }}
                />
                <span className="text-xs text-mute">
                  target NC-ROAS
                  {own != null ? <span className="ml-1 text-gold uppercase tracking-wider text-[10px] font-semibold">yours</span> : <span className="ml-1">· forecast says {l.modelRoas.toFixed(2)}×</span>}
                </span>
              </div>
            </div>
          );
        })}
        <div className="rounded-lg border border-line p-3">
          <div className="text-sm font-semibold text-ink">On-plan band</div>
          <div className="mt-2 flex items-center gap-2">
            <input
              className="input w-24 text-right tabular-nums"
              type="number"
              step={1}
              min={1}
              max={100}
              disabled={!canEdit}
              aria-label="Spend tolerance percent"
              value={Math.round((state.tolerance ?? 0.1) * 100)}
              onChange={(e) => save({ ...state, tolerance: Math.max(0.01, Math.min(1, (num(e.target.value) ?? 10) / 100)) })}
            />
            <span className="text-xs text-mute">% from target spend still counts as on plan</span>
          </div>
        </div>
      </div>
      {busy && <div className="text-xs text-mute mt-2">Saving…</div>}
    </Card>
  );
}

// ---- the table -------------------------------------------------------------

function TrackerTable({
  tracker,
  lines,
  store,
  today,
  canEdit,
  single,
  c,
}: {
  tracker: Tracker;
  lines: Tracker["lines"];
  store: Record<string, StoreDay>;
  today: string;
  canEdit: boolean;
  single: boolean;
  c: string;
}) {
  const [draft, setDraft] = useState<Record<string, Entry>>({});
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [, start] = useTransition();

  const key = (date: string, lineId: string) => `${date}|${lineId}`;
  const valueOf = (date: string, lineId: string, cell: Cell): Entry =>
    draft[key(date, lineId)] ?? { spend: cell.actualSpend == null ? "" : String(cell.actualSpend), ncRevenue: cell.ncRevenue == null ? "" : String(cell.ncRevenue) };

  const edit = (date: string, lineId: string, patch: Partial<Entry>, cell: Cell) => {
    setDraft((d) => ({ ...d, [key(date, lineId)]: { ...valueOf(date, lineId, cell), ...patch } }));
  };

  const commit = () => {
    const rows: SpendActual[] = Object.entries(draft).map(([k, v]) => {
      const [date, lineId] = k.split("|");
      return { date, lineId, spend: num(v.spend), ncRevenue: num(v.ncRevenue) };
    });
    if (!rows.length || !canEdit) return;
    setSaving(true);
    start(async () => {
      await saveSpendActuals(rows);
      setDraft({});
      setSaving(false);
      setSavedAt(new Date().toLocaleTimeString());
    });
  };

  const dirty = Object.keys(draft).length > 0;

  // Only days that have already happened can be entered. The rest is the plan.
  const rows = useMemo(() => tracker.rows, [tracker.rows]);

  return (
    <Card
      title="Day by day"
      hint={`Blue-edged cells are yours to fill in. ${single ? "Where your store already reports the number, it is offered next to the cell." : "Scroll right for the All lines column — that is where the day's verdict is. Store totals sit under it as a cross-check."}`}
      actions={
        canEdit ? (
          <div className="flex items-center gap-2">
            {savedAt && !dirty && !saving && <span className="text-xs text-mute">Saved {savedAt}</span>}
            {(dirty || saving) && (
              <button className="btn btn-primary" onClick={commit} disabled={saving}>
                {saving ? "Saving…" : `Save ${Object.keys(draft).length} change${Object.keys(draft).length === 1 ? "" : "s"}`}
              </button>
            )}
          </div>
        ) : (
          <Pill tone="mute">read-only</Pill>
        )
      }
    >
      <div className="overflow-x-auto -mx-4 px-4">
        <table className="table min-w-full">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-card">Date</th>
              {lines.map((l) => (
                <th key={l.id} colSpan={5} className="text-center border-l border-line">
                  {l.name}
                  <span className="ml-2 font-normal text-mute">target {x2(l.targetRoas)}</span>
                </th>
              ))}
              {lines.length > 1 && (
                <th colSpan={5} className="text-center border-l border-line">
                  All lines
                </th>
              )}
            </tr>
            <tr>
              <th className="sticky left-0 z-10 bg-card" />
              {lines.map((l) => (
                <SubHead key={l.id} />
              ))}
              {lines.length > 1 && <SubHead total />}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const sd = store[r.date];
              return (
                <tr key={r.date} id={`day-${r.date}`} className={`scroll-mt-24 ${r.isToday ? "bg-gold-dim" : ""}`}>
                  <td className={`sticky left-0 z-10 whitespace-nowrap ${r.isToday ? "bg-gold-dim" : "bg-card"}`}>
                    <span className="text-mute">{r.weekday}</span> <span className={r.isFuture ? "text-dim" : "text-ink"}>{r.label}</span>
                    {r.isToday && <span className="ml-2 text-[10px] uppercase tracking-wider text-gold font-semibold">today</span>}
                  </td>

                  {lines.map((l) => {
                    const cell = r.cells[l.id];
                    const v = valueOf(r.date, l.id, cell);
                    const st = STATUS[cell.status];
                    const offer = single && sd && !r.isFuture;
                    return (
                      <LineCells
                        key={l.id}
                        cell={cell}
                        v={v}
                        c={c}
                        editable={canEdit && !r.isFuture}
                        tone={toneBg[st.tone]}
                        statusLabel={st.short}
                        statusTone={st.tone}
                        onSpend={(s) => edit(r.date, l.id, { spend: s }, cell)}
                        onRev={(s) => edit(r.date, l.id, { ncRevenue: s }, cell)}
                        offer={offer ? sd : null}
                        onUse={
                          offer && canEdit
                            ? () => edit(r.date, l.id, { spend: sd.spend == null ? v.spend : String(sd.spend), ncRevenue: sd.ncRevenue == null ? v.ncRevenue : String(sd.ncRevenue) }, cell)
                            : null
                        }
                      />
                    );
                  })}

                  {lines.length > 1 && (
                    <>
                      <td className="num border-l border-line text-dim">{money(r.total.targetSpend, c)}</td>
                      <td className="num text-ink">{money(r.total.actualSpend, c)}</td>
                      <td className="num text-dim">{signedPct(r.total.spendVsTarget)}</td>
                      <td className="num">
                        <span className="text-ink">{x2(r.total.actualRoas)}</span>
                        <span className="text-mute"> / {x2(r.total.blendedTargetRoas)}</span>
                      </td>
                      <td className={`${toneBg[STATUS[r.total.status].tone]} whitespace-nowrap`}>
                        {r.total.status === "none" ? <span className="text-mute">—</span> : <Pill tone={STATUS[r.total.status].tone}>{STATUS[r.total.status].short}</Pill>}
                        {sd && !r.isFuture && r.total.actualSpend == null && sd.spend != null && <div className="text-[11px] text-mute mt-1">store: {money(sd.spend, c)}</div>}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="text-sm text-mute">Your forecast doesn&apos;t cover today. Open Forecast and move the model start date.</p>}
      <p className="text-xs text-mute mt-3">
        Targets read from your forecast · NC-ROAS is new-customer revenue ÷ ad spend for the same line and day · marketplace revenue and marketplace ad spend belong in neither
        {today ? "" : ""}
      </p>
    </Card>
  );
}

function SubHead({ total = false }: { total?: boolean }) {
  return (
    <>
      <th className="num border-l border-line">Target</th>
      <th className="num">Actual</th>
      <th className="num">vs</th>
      <th className="num">{total ? "NC-ROAS / target" : "NC-ROAS"}</th>
      <th>Status</th>
    </>
  );
}

function LineCells({
  cell,
  v,
  c,
  editable,
  tone,
  statusLabel,
  statusTone,
  onSpend,
  onRev,
  offer,
  onUse,
}: {
  cell: Cell;
  v: Entry;
  c: string;
  editable: boolean;
  tone: string;
  statusLabel: string;
  statusTone: "good" | "warn" | "bad" | "mute";
  onSpend: (s: string) => void;
  onRev: (s: string) => void;
  offer: StoreDay | null;
  onUse: (() => void) | null;
}) {
  return (
    <>
      <td className="num border-l border-line text-dim whitespace-nowrap">{cell.targetSpend ? money(cell.targetSpend, c) : "—"}</td>
      <td className="num">
        {editable ? (
          <input
            className="input w-24 text-right tabular-nums border-info font-medium"
            inputMode="decimal"
            aria-label="Actual spend"
            placeholder="—"
            value={v.spend}
            onChange={(e) => onSpend(e.target.value)}
          />
        ) : (
          <span className="text-dim">{money(cell.actualSpend, c)}</span>
        )}
      </td>
      <td className="num text-dim">{signedPct(cell.spendVsTarget)}</td>
      <td className="num">
        {editable ? (
          <div className="flex items-center justify-end gap-1">
            <input
              className="input w-24 text-right tabular-nums border-info font-medium"
              inputMode="decimal"
              aria-label="New-customer revenue"
              placeholder="NC rev"
              value={v.ncRevenue}
              onChange={(e) => onRev(e.target.value)}
            />
            <span className="w-12 text-right text-ink tabular-nums">{x2(cell.actualRoas)}</span>
          </div>
        ) : (
          <span className="text-dim">{x2(cell.actualRoas)}</span>
        )}
      </td>
      <td className={`${tone} whitespace-nowrap`}>
        {cell.status === "none" ? <span className="text-mute">—</span> : <Pill tone={statusTone}>{statusLabel}</Pill>}
        {onUse && offer && (offer.spend != null || offer.ncRevenue != null) && cell.actualSpend == null && (
          <button type="button" className="block text-[11px] text-gold-soft hover:underline mt-1" onClick={onUse}>
            use store: {money(offer.spend, c)}
            {offer.ncRevenue != null ? ` / ${money(offer.ncRevenue, c)}` : ""}
          </button>
        )}
      </td>
    </>
  );
}

function Legend() {
  return (
    <Card title="What the colours mean">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(["scaling", "on-track", "under", "fix-roas", "cut-back"] as const).map((k) => (
          <div key={k} className="flex gap-2">
            <Pill tone={STATUS[k].tone}>{STATUS[k].short}</Pill>
            <p className="text-xs text-mute flex-1">{STATUS[k].help}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-mute mt-3">
        Spend and NC-ROAS only mean something together. Forty percent over plan is the best day of the month if the ROAS target held, and the worst one if it didn&apos;t — which is the whole reason this
        table puts them side by side rather than on two different screens.
      </p>
    </Card>
  );
}
