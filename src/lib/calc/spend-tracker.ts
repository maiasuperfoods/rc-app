/**
 * Daily spend vs target tracker.
 *
 * The question this answers every morning is narrow and specific: given what the plan says I
 * should spend today, and what my money actually bought yesterday, do I push, hold or pull back?
 *
 * Nothing here is a second plan. Target daily spend and target NC-ROAS are read straight out of
 * the brand's saved forecast — the same `runForecast` result the Forecast page renders — so the
 * tracker and the cash plan can never disagree. The student stores only what actually happened,
 * plus a target NC-ROAS per line if they want to hold themselves to a number other than the
 * model's.
 *
 * NC-ROAS throughout is new-customer revenue divided by ad spend, both for the same line and the
 * same day. Marketplace revenue and marketplace ad spend belong to neither side of that ratio.
 *
 * Pure functions, no I/O.
 */

import type { SpendActual, SpendState } from "@/lib/types";
import type { ForecastInputs, ForecastResult } from "./forecast";

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(Date.parse(`${s}T00:00:00Z`) + n * DAY));

export type SpendStatus = "scaling" | "on-track" | "under" | "fix-roas" | "cut-back" | "none";

/**
 * The five verdicts. Green means the decision you made was the right one, amber means fix
 * something before you spend more, red means the spend is running ahead of what it earns.
 */
export const STATUS: Record<SpendStatus, { label: string; short: string; tone: "good" | "warn" | "bad" | "mute"; help: string }> = {
  scaling: { label: "Strong — keep scaling", short: "Scaling", tone: "good", help: "You spent above plan and still beat your target NC-ROAS. This is the day to push." },
  "on-track": { label: "On track", short: "On track", tone: "good", help: "Spend landed on plan and NC-ROAS held. Nothing to change." },
  under: { label: "Under plan — room to scale", short: "Under plan", tone: "warn", help: "NC-ROAS is at or above target but you spent less than the plan called for. The plan assumes this money goes out; left unspent it pushes revenue into later weeks." },
  "fix-roas": { label: "Fix NC-ROAS before adding spend", short: "Fix ROAS", tone: "warn", help: "NC-ROAS came in under target while spend was on or below plan. Adding budget on top of this makes the gap bigger, not smaller." },
  "cut-back": { label: "Cut back", short: "Cut back", tone: "bad", help: "You spent above plan and NC-ROAS came in under target. Every extra dollar here is bought at a loss against the plan." },
  none: { label: "—", short: "—", tone: "mute", help: "Nothing entered for this day yet." },
};

export interface Cell {
  targetSpend: number;
  /** Where the target came from: the forecast's own modelled ROAS, or a number the student set. */
  targetRoas: number;
  targetRoasIsOwn: boolean;
  actualSpend: number | null;
  ncRevenue: number | null;
  actualRoas: number | null;
  /** (actual − target) / target. Null when nothing was entered or the plan asked for nothing. */
  spendVsTarget: number | null;
  status: SpendStatus;
}

export interface TotalCell extends Cell {
  /** Each line's target NC-ROAS weighted by what that line actually spent — the only fair blended target. */
  blendedTargetRoas: number;
  /** Dollars of new-customer revenue above (or below) what the target would have produced at this spend. */
  ncRevenueVsTarget: number | null;
}

export interface TrackerRow {
  date: string;
  label: string;
  weekday: string;
  isToday: boolean;
  isFuture: boolean;
  hasActuals: boolean;
  cells: Record<string, Cell>;
  total: TotalCell;
}

export interface TrackerSummary extends TotalCell {
  label: string;
  from: string | null;
  to: string | null;
  days: number;
  cells: Record<string, Cell>;
}

export interface TrackerLine {
  id: string;
  name: string;
  targetRoas: number;
  targetRoasIsOwn: boolean;
  modelRoas: number;
}

export interface Tracker {
  lines: TrackerLine[];
  rows: TrackerRow[];
  last7: TrackerSummary;
  mtd: TrackerSummary;
  /** The most recent day with anything entered. Drives both summaries, exactly as the sheet does. */
  latestActual: string | null;
  tolerance: number;
  modelStart: string;
  modelEnd: string;
}

/** Target daily spend and modelled NC-ROAS for every line on every day the forecast covers. */
function targetIndex(inputs: ForecastInputs, result: ForecastResult) {
  const byLineDate = new Map<string, { spend: number; roas: number }>();
  for (const line of result.lines) {
    for (const lw of line.weeks) {
      const meta = result.weeks[lw.idx - 1];
      if (!meta) continue;
      for (let date = meta.start; date <= meta.end; date = addDays(date, 1)) {
        if (date < inputs.startDate) continue;
        byLineDate.set(`${line.id}|${date}`, { spend: lw.dailySpend, roas: lw.roas });
      }
    }
  }
  return byLineDate;
}

/**
 * The decision rule. Spend is judged against the plan within a tolerance band; NC-ROAS is judged
 * against target. Crossing the two gives the verdict — which is the whole point of the tracker:
 * neither number means anything on its own. Spending 40% over plan is excellent on a day that
 * beat its ROAS target and reckless on a day that missed it.
 */
export function spendStatus(args: { targetSpend: number; actualSpend: number | null; targetRoas: number; actualRoas: number | null; tolerance: number }): SpendStatus {
  const { targetSpend, actualSpend, targetRoas, actualRoas, tolerance } = args;
  if (actualSpend == null || actualRoas == null || !targetRoas) return "none";
  const vs = targetSpend > 0 ? (actualSpend - targetSpend) / targetSpend : actualSpend > 0 ? 1 : 0;
  const over = vs > tolerance;
  const under = vs < -tolerance;
  const roasOk = actualRoas >= targetRoas;
  if (roasOk) return over ? "scaling" : under ? "under" : "on-track";
  return over ? "cut-back" : "fix-roas";
}

function emptyCell(targetSpend: number, targetRoas: number, isOwn: boolean): Cell {
  return { targetSpend, targetRoas, targetRoasIsOwn: isOwn, actualSpend: null, ncRevenue: null, actualRoas: null, spendVsTarget: null, status: "none" };
}

/** Roll a set of per-line cells into the all-lines column. */
function total(cells: Cell[], tolerance: number): TotalCell {
  const targetSpend = cells.reduce((t, c) => t + c.targetSpend, 0);
  const entered = cells.filter((c) => c.actualSpend != null);
  const actualSpend = entered.length ? entered.reduce((t, c) => t + (c.actualSpend ?? 0), 0) : null;
  const withRev = cells.filter((c) => c.ncRevenue != null && c.actualSpend != null);
  const ncRevenue = withRev.length ? withRev.reduce((t, c) => t + (c.ncRevenue ?? 0), 0) : null;

  // Blended target weighted by where the money actually went; before any spend is entered, by
  // where the plan says it will go. A blended target weighted any other way flatters whichever
  // line happens to carry the easier number.
  const mixBase = entered.length ? entered : cells;
  const mixWeight = mixBase.reduce((t, c) => t + (entered.length ? (c.actualSpend ?? 0) : c.targetSpend), 0);
  const blendedTargetRoas = mixWeight > 0 ? mixBase.reduce((t, c) => t + (entered.length ? (c.actualSpend ?? 0) : c.targetSpend) * c.targetRoas, 0) / mixWeight : 0;

  const roasSpend = withRev.reduce((t, c) => t + (c.actualSpend ?? 0), 0);
  const actualRoas = ncRevenue != null && roasSpend > 0 ? ncRevenue / roasSpend : null;
  const targetRevenue = withRev.reduce((t, c) => t + (c.actualSpend ?? 0) * c.targetRoas, 0);
  const spendVsTarget = actualSpend != null && targetSpend > 0 ? (actualSpend - targetSpend) / targetSpend : null;

  return {
    targetSpend,
    targetRoas: blendedTargetRoas,
    targetRoasIsOwn: cells.some((c) => c.targetRoasIsOwn),
    actualSpend,
    ncRevenue,
    actualRoas,
    spendVsTarget,
    blendedTargetRoas,
    ncRevenueVsTarget: ncRevenue != null ? ncRevenue - targetRevenue : null,
    status: spendStatus({ targetSpend, actualSpend, targetRoas: blendedTargetRoas, actualRoas, tolerance }),
  };
}

/** Sum a date range into one summary row, per line and blended. */
function summarise(label: string, rows: TrackerRow[], lines: TrackerLine[], tolerance: number): TrackerSummary {
  const cells: Record<string, Cell> = {};
  for (const line of lines) {
    const mine = rows.map((r) => r.cells[line.id]).filter(Boolean);
    const targetSpend = mine.reduce((t, c) => t + c.targetSpend, 0);
    const entered = mine.filter((c) => c.actualSpend != null);
    const actualSpend = entered.length ? entered.reduce((t, c) => t + (c.actualSpend ?? 0), 0) : null;
    const withRev = mine.filter((c) => c.ncRevenue != null && c.actualSpend != null);
    const ncRevenue = withRev.length ? withRev.reduce((t, c) => t + (c.ncRevenue ?? 0), 0) : null;
    const roasSpend = withRev.reduce((t, c) => t + (c.actualSpend ?? 0), 0);
    const actualRoas = ncRevenue != null && roasSpend > 0 ? ncRevenue / roasSpend : null;
    cells[line.id] = {
      targetSpend,
      targetRoas: line.targetRoas,
      targetRoasIsOwn: line.targetRoasIsOwn,
      actualSpend,
      ncRevenue,
      actualRoas,
      spendVsTarget: actualSpend != null && targetSpend > 0 ? (actualSpend - targetSpend) / targetSpend : null,
      status: spendStatus({ targetSpend, actualSpend, targetRoas: line.targetRoas, actualRoas, tolerance }),
    };
  }
  const withData = rows.filter((r) => r.hasActuals);
  return {
    ...total(Object.values(cells), tolerance),
    label,
    cells,
    from: rows[0]?.date ?? null,
    to: rows[rows.length - 1]?.date ?? null,
    days: withData.length,
  };
}

export function buildTracker(args: {
  inputs: ForecastInputs;
  result: ForecastResult;
  actuals: SpendActual[];
  state: SpendState;
  today: string;
  /** Days of history to show above today, and days of plan below it. */
  back?: number;
  forward?: number;
}): Tracker {
  const { inputs, result, actuals, state, today } = args;
  const back = args.back ?? 14;
  const forward = args.forward ?? 21;
  const tolerance = state.tolerance ?? 0.1;
  const targets = targetIndex(inputs, result);

  const modelStart = inputs.startDate;
  const modelEnd = result.weeks[result.weeks.length - 1]?.end ?? inputs.startDate;

  // A line's target NC-ROAS is the forecast's modelled ROAS for the current week unless the
  // student has set their own. Showing a target that moves week to week with the model is the
  // honest version: the plan itself expects ROAS to change as spend scales.
  const thisWeek = result.weeks.find((w) => today >= w.start && today <= w.end) ?? result.weeks[0];
  const lines: TrackerLine[] = result.lines.map((l) => {
    const modelRoas = l.weeks[(thisWeek?.idx ?? 1) - 1]?.roas ?? 0;
    const own = state.targetRoas?.[l.id];
    return { id: l.id, name: l.name, modelRoas, targetRoas: own ?? modelRoas, targetRoasIsOwn: own != null };
  });

  const byKey = new Map(actuals.map((a) => [`${a.lineId}|${a.date}`, a]));

  const makeRow = (date: string): TrackerRow => {
    const cells: Record<string, Cell> = {};
    for (const line of lines) {
      const t = targets.get(`${line.id}|${date}`);
      const own = state.targetRoas?.[line.id];
      const cell = emptyCell(t?.spend ?? 0, own ?? t?.roas ?? 0, own != null);
      const a = byKey.get(`${line.id}|${date}`);
      if (a) {
        cell.actualSpend = a.spend ?? null;
        cell.ncRevenue = a.ncRevenue ?? null;
        cell.actualRoas = a.spend && a.spend > 0 && a.ncRevenue != null ? a.ncRevenue / a.spend : null;
        cell.spendVsTarget = cell.actualSpend != null && cell.targetSpend > 0 ? (cell.actualSpend - cell.targetSpend) / cell.targetSpend : null;
        cell.status = spendStatus({ targetSpend: cell.targetSpend, actualSpend: cell.actualSpend, targetRoas: cell.targetRoas, actualRoas: cell.actualRoas, tolerance });
      }
      cells[line.id] = cell;
    }
    const d = new Date(`${date}T00:00:00Z`);
    return {
      date,
      label: d.toLocaleDateString(undefined, { timeZone: "UTC", month: "short", day: "numeric" }),
      weekday: d.toLocaleDateString(undefined, { timeZone: "UTC", weekday: "short" }),
      isToday: date === today,
      isFuture: date > today,
      hasActuals: Object.values(cells).some((c) => c.actualSpend != null),
      cells,
      total: total(Object.values(cells), tolerance),
    };
  };

  const rows: TrackerRow[] = [];
  for (let date = addDays(today, -back); date <= addDays(today, forward); date = addDays(date, 1)) {
    if (date >= modelStart && date <= modelEnd) rows.push(makeRow(date));
  }

  const entered = actuals.filter((a) => a.spend != null).map((a) => a.date).sort();
  const latestActual = entered[entered.length - 1] ?? null;
  const anchor = latestActual ?? today;
  const last7From = addDays(anchor, -6);
  const mtdFrom = `${anchor.slice(0, 7)}-01`;

  // The summaries read every actual the brand has, not only the days on screen.
  const onScreen = new Map(rows.map((r) => [r.date, r]));
  const allRows: TrackerRow[] = [];
  for (let date = last7From < mtdFrom ? last7From : mtdFrom; date <= anchor; date = addDays(date, 1)) {
    if (date < modelStart || date > modelEnd) continue;
    allRows.push(onScreen.get(date) ?? makeRow(date));
  }

  return {
    lines,
    rows,
    last7: summarise("Last 7 days", allRows.filter((r) => r.date >= last7From && r.date <= anchor), lines, tolerance),
    mtd: summarise("Month to date", allRows.filter((r) => r.date >= mtdFrom && r.date <= anchor), lines, tolerance),
    latestActual,
    tolerance,
    modelStart,
    modelEnd,
  };
}
