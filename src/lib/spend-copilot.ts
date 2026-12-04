/**
 * The spend copilot that sits above the daily tracker.
 *
 * A student types what they want in their own words — "push the main line to $4k a day by the
 * end of January", "my ROAS target is unrealistic, hold me to 0.9", "we're overspending, pull
 * back to plan" — and this turns it into a specific set of changes to the forecast and the
 * tracker.
 *
 * It never writes anything. It returns proposals, each one described in a sentence written by
 * this file rather than by the model, and the student applies them. That ordering matters: the
 * forecast is the brand's cash plan, and a model that could quietly rewrite it would make every
 * number downstream untrustworthy. What the student sees described is exactly what applyOps
 * does, because both come from the same Op.
 */

import { ask } from "@/lib/anthropic";
import type { ResolvedKey } from "@/lib/integrations/anthropic";
import type { ForecastInputs, ForecastResult } from "@/lib/calc/forecast";
import type { SpendState } from "@/lib/types";
import type { Tracker } from "@/lib/calc/spend-tracker";

export type Op =
  | { kind: "target-roas"; lineId: string; value: number }
  | { kind: "model-roas"; lineId: string; atStart?: number; atScale?: number }
  | { kind: "daily-spend"; lineId: string; amount: number; from: string; to: string }
  | { kind: "ramp"; lineId: string; dailySpendStart?: number; dailySpendTarget1?: number; target1Date?: string; dailySpendTarget2?: number; target2Date?: string; weeklyGrowthAfter?: number }
  | { kind: "clear-overrides"; lineId: string }
  | { kind: "tolerance"; value: number };

export interface Proposal {
  op: Op;
  /** Written here, not by the model, so the sentence and the change can never disagree. */
  summary: string;
}

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const x2 = (n: number) => `${n.toFixed(2)}×`;
const day = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", month: "short", day: "numeric" });

/** Model week containing a date, or the nearest one inside the horizon. */
function weekAt(result: ForecastResult, date: string): number | null {
  const hit = result.weeks.find((w) => date >= w.start && date <= w.end);
  if (hit) return hit.idx;
  const first = result.weeks[0];
  const last = result.weeks[result.weeks.length - 1];
  if (!first || !last) return null;
  if (date < first.start) return first.idx;
  if (date > last.end) return last.idx;
  return null;
}

export function describe(op: Op, inputs: ForecastInputs): string {
  const name = (id: string) => inputs.lines.find((l) => l.id === id)?.name ?? "that line";
  switch (op.kind) {
    case "target-roas":
      return `Hold ${name(op.lineId)} to a target NC-ROAS of ${x2(op.value)} in the tracker.`;
    case "model-roas": {
      const parts = [op.atStart != null ? `${x2(op.atStart)} now` : null, op.atScale != null ? `${x2(op.atScale)} at scale` : null].filter(Boolean);
      return `Change what the forecast assumes ${name(op.lineId)} will return: ${parts.join(", ")}. This moves the cash plan, not just the tracker.`;
    }
    case "daily-spend":
      return `Set ${name(op.lineId)} to ${money(op.amount)} a day from ${day(op.from)} to ${day(op.to)}, replacing the ramp for those weeks.`;
    case "ramp": {
      const bits: string[] = [];
      if (op.dailySpendStart != null) bits.push(`start at ${money(op.dailySpendStart)}/day`);
      if (op.dailySpendTarget1 != null) bits.push(`reach ${money(op.dailySpendTarget1)}/day${op.target1Date ? ` by ${day(op.target1Date)}` : ""}`);
      if (op.dailySpendTarget2 != null) bits.push(`then ${money(op.dailySpendTarget2)}/day${op.target2Date ? ` by ${day(op.target2Date)}` : ""}`);
      if (op.weeklyGrowthAfter != null) bits.push(`grow ${(op.weeklyGrowthAfter * 100).toFixed(1)}%/week after that`);
      return `Reshape the ${name(op.lineId)} ramp: ${bits.join(", ")}.`;
    }
    case "clear-overrides":
      return `Drop every hand-set weekly spend on ${name(op.lineId)} and go back to the ramp.`;
    case "tolerance":
      return `Count a day as on plan when spend is within ${(op.value * 100).toFixed(0)}% of target.`;
  }
}

/** Applies proposals to a copy of the inputs and tracker settings. Pure. */
export function applyOps(inputs: ForecastInputs, state: SpendState, result: ForecastResult, ops: Op[]): { inputs: ForecastInputs; state: SpendState } {
  const next: ForecastInputs = { ...inputs, lines: inputs.lines.map((l) => ({ ...l, spendOverrides: { ...l.spendOverrides } })) };
  const nextState: SpendState = { ...state, targetRoas: { ...state.targetRoas } };
  const line = (id: string) => next.lines.find((l) => l.id === id);

  for (const op of ops) {
    switch (op.kind) {
      case "target-roas":
        nextState.targetRoas[op.lineId] = op.value;
        break;
      case "tolerance":
        nextState.tolerance = Math.min(1, Math.max(0.01, op.value));
        break;
      case "model-roas": {
        const l = line(op.lineId);
        if (!l) break;
        if (op.atStart != null) l.roasStart = op.atStart;
        if (op.atScale != null) l.roasScale = op.atScale;
        break;
      }
      case "daily-spend": {
        const l = line(op.lineId);
        if (!l) break;
        const from = weekAt(result, op.from);
        const to = weekAt(result, op.to);
        if (from == null || to == null) break;
        for (let w = Math.min(from, to); w <= Math.max(from, to); w++) l.spendOverrides[w] = Math.max(0, op.amount);
        break;
      }
      case "clear-overrides": {
        const l = line(op.lineId);
        if (l) l.spendOverrides = {};
        break;
      }
      case "ramp": {
        const l = line(op.lineId);
        if (!l) break;
        if (op.dailySpendStart != null) l.dailySpendStart = Math.max(0, op.dailySpendStart);
        if (op.dailySpendTarget1 != null) l.dailySpendTarget1 = Math.max(0, op.dailySpendTarget1);
        if (op.dailySpendTarget2 != null) l.dailySpendTarget2 = Math.max(0, op.dailySpendTarget2);
        if (op.weeklyGrowthAfter != null) l.weeklyGrowthAfter = Math.max(-0.5, Math.min(0.5, op.weeklyGrowthAfter));
        const w1 = op.target1Date ? weekAt(result, op.target1Date) : null;
        const w2 = op.target2Date ? weekAt(result, op.target2Date) : null;
        if (w1 != null) l.target1Week = w1;
        if (w2 != null) l.target2Week = Math.max(w2, l.target1Week);
        break;
      }
    }
  }
  return { inputs: next, state: nextState };
}

// ---- the model call --------------------------------------------------------

const TOOLS = [
  {
    name: "set_target_nc_roas",
    description: "Set the target NC-ROAS the tracker holds a line to. This is the bar the student grades themselves against each morning; it does not change the cash forecast.",
    input_schema: {
      type: "object",
      properties: { line_id: { type: "string" }, value: { type: "number", description: "New-customer revenue per dollar of ad spend, e.g. 0.85" } },
      required: ["line_id", "value"],
    },
  },
  {
    name: "set_model_nc_roas",
    description: "Change what the forecast assumes a line will return, now and at scale. Use only when the student is saying the plan itself is wrong, because this moves every cash number downstream.",
    input_schema: {
      type: "object",
      properties: { line_id: { type: "string" }, at_start: { type: "number" }, at_scale: { type: "number" } },
      required: ["line_id"],
    },
  },
  {
    name: "set_daily_spend",
    description: "Pin a line to a fixed daily ad spend over a date range, replacing the ramp for those weeks. Use for 'hold at', 'pull back to', 'spend X until'.",
    input_schema: {
      type: "object",
      properties: {
        line_id: { type: "string" },
        amount: { type: "number", description: "Daily spend in the brand's currency" },
        from: { type: "string", description: "ISO date, YYYY-MM-DD" },
        to: { type: "string", description: "ISO date, YYYY-MM-DD" },
      },
      required: ["line_id", "amount", "from", "to"],
    },
  },
  {
    name: "set_ramp",
    description: "Reshape a line's spend ramp: where it starts, the daily spend it should reach and by when, and how fast it grows after that. Use for 'get to X a day by <date>' and 'scale slower'.",
    input_schema: {
      type: "object",
      properties: {
        line_id: { type: "string" },
        daily_spend_start: { type: "number" },
        daily_spend_target_1: { type: "number" },
        target_1_date: { type: "string", description: "ISO date" },
        daily_spend_target_2: { type: "number" },
        target_2_date: { type: "string", description: "ISO date" },
        weekly_growth_after: { type: "number", description: "Weekly growth once the last target is reached, e.g. 0.02 for +2%/week" },
      },
      required: ["line_id"],
    },
  },
  { name: "clear_spend_overrides", description: "Remove every hand-set weekly spend on a line so it follows its ramp again.", input_schema: { type: "object", properties: { line_id: { type: "string" } }, required: ["line_id"] } },
  { name: "set_tolerance", description: "How far from target daily spend still counts as on plan, as a fraction. 0.1 means ±10%.", input_schema: { type: "object", properties: { value: { type: "number" } }, required: ["value"] } },
];

const SYSTEM = `You are the spend copilot inside a direct-to-consumer brand's cash forecast. The student tells you what they want to do with their ad spend or their NC-ROAS target, and you turn it into concrete changes by calling the tools.

Rules:
- Only ever touch the lines listed in the facts, using their exact line_id.
- Work from the facts given. Never invent a number the student did not ask for and the facts do not support.
- Prefer the smallest change that does what they asked. "Hold at $2k until the 20th" is set_daily_spend, not a whole new ramp.
- set_model_nc_roas rewrites the cash plan's assumptions. Use it only when the student is explicitly saying the plan's own ROAS assumption is wrong, not when they just want a tougher target to hit — that is set_target_nc_roas.
- If the request is ambiguous about which line, or about dates, do not guess: call no tools and ask one short clarifying question.
- If they are asking a question rather than requesting a change ("am I overspending?"), answer it in two or three sentences and call no tools.

After the tool calls, write two or three plain sentences: what you changed, and the one thing the numbers say they should watch. Mention a risk only when the facts show one — a line below its ROAS target getting more budget, or a plan that runs cash down. No preamble.`;

export interface CopilotResult {
  text: string;
  proposals: Proposal[];
}

function facts(inputs: ForecastInputs, result: ForecastResult, tracker: Tracker, today: string): string {
  const lines = tracker.lines.map((l) => {
    const li = inputs.lines.find((x) => x.id === l.id);
    const last7 = tracker.last7.cells[l.id];
    const overrides = Object.keys(li?.spendOverrides ?? {}).length;
    return [
      `line_id=${l.id} name="${l.name}"`,
      `  target NC-ROAS now: ${x2(l.targetRoas)}${l.targetRoasIsOwn ? " (set by the student)" : " (from the forecast model)"}`,
      `  forecast assumes ROAS ${x2(li?.roasStart ?? 0)} at ramp start, ${x2(li?.roasScale ?? 0)} at scale`,
      `  ramp: ${money(li?.dailySpendStart ?? 0)}/day → ${money(li?.dailySpendTarget1 ?? 0)}/day by model week ${li?.target1Week ?? "–"} → ${money(li?.dailySpendTarget2 ?? 0)}/day by week ${li?.target2Week ?? "–"}, then ${((li?.weeklyGrowthAfter ?? 0) * 100).toFixed(1)}%/week`,
      overrides ? `  ${overrides} week(s) pinned to a hand-set daily spend` : null,
      last7
        ? `  last 7 days: target ${money(last7.targetSpend)}, actual ${last7.actualSpend == null ? "not entered" : money(last7.actualSpend)}, NC-ROAS ${last7.actualRoas == null ? "not entered" : x2(last7.actualRoas)} → ${last7.status}`
        : null,
    ]
      .filter(Boolean)
      .join("\n");
  });

  const w = result.weeks;
  return [
    `Today is ${today}. The forecast runs ${w[0]?.start ?? "–"} to ${w[w.length - 1]?.end ?? "–"} (${w.length} weeks). Model week 1 starts ${inputs.startDate}.`,
    `Currency amounts are in the brand's own currency. Spend tolerance is ±${(tracker.tolerance * 100).toFixed(0)}%.`,
    `Cash: lowest point in the plan ${money(result.summary.minCash)} in ${result.summary.minCashWeek}, ending ${money(result.summary.cashEnd)}, buffer ${money(inputs.cashBuffer)}${result.summary.firstBelowBuffer ? `, first below buffer in ${result.summary.firstBelowBuffer}` : ""}.`,
    `All lines, last 7 days: target ${money(tracker.last7.targetSpend)}, actual ${tracker.last7.actualSpend == null ? "not entered" : money(tracker.last7.actualSpend)}, NC-ROAS ${tracker.last7.actualRoas == null ? "not entered" : x2(tracker.last7.actualRoas)} against a blended target of ${x2(tracker.last7.blendedTargetRoas)}.`,
    "",
    "LINES:",
    ...lines,
  ].join("\n");
}

export async function proposeSpendChanges(args: {
  request: string;
  inputs: ForecastInputs;
  result: ForecastResult;
  tracker: Tracker;
  today: string;
  history?: { role: "user" | "assistant"; content: string }[];
  key: ResolvedKey | null;
}): Promise<{ result: CopilotResult; error?: undefined } | { result?: undefined; error: string }> {
  if (!args.key) return { error: "No Claude key is available yet. Connect your own on the Connections page, or ask your coach." };
  const res = await ask({
    label: "spend-copilot",
    apiKey: args.key.key,
    keySource: args.key.source,
    system: SYSTEM,
    maxTokens: 1200,
    tools: TOOLS,
    messages: [
      ...(args.history ?? []).slice(-6),
      { role: "user" as const, content: `FACTS:\n${facts(args.inputs, args.result, args.tracker, args.today)}\n\nREQUEST: ${args.request}` },
    ],
  });
  if (res.error) return { error: res.error.human };

  const ids = new Set(args.inputs.lines.map((l) => l.id));
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

  const ops: Op[] = [];
  for (const t of res.reply.toolUses) {
    const i = t.input;
    const lineId = typeof i.line_id === "string" ? i.line_id : "";
    if (t.name !== "set_tolerance" && !ids.has(lineId)) continue; // a line the model invented
    switch (t.name) {
      case "set_target_nc_roas": {
        const v = num(i.value);
        if (v != null && v > 0) ops.push({ kind: "target-roas", lineId, value: v });
        break;
      }
      case "set_model_nc_roas": {
        const atStart = num(i.at_start);
        const atScale = num(i.at_scale);
        if (atStart != null || atScale != null) ops.push({ kind: "model-roas", lineId, atStart, atScale });
        break;
      }
      case "set_daily_spend": {
        const amount = num(i.amount);
        const from = date(i.from);
        const to = date(i.to);
        if (amount != null && from && to) ops.push({ kind: "daily-spend", lineId, amount, from, to });
        break;
      }
      case "set_ramp": {
        const op: Op = {
          kind: "ramp",
          lineId,
          dailySpendStart: num(i.daily_spend_start),
          dailySpendTarget1: num(i.daily_spend_target_1),
          target1Date: date(i.target_1_date),
          dailySpendTarget2: num(i.daily_spend_target_2),
          target2Date: date(i.target_2_date),
          weeklyGrowthAfter: num(i.weekly_growth_after),
        };
        if (Object.values(op).some((v) => v !== undefined && v !== "ramp" && v !== lineId)) ops.push(op);
        break;
      }
      case "clear_spend_overrides":
        ops.push({ kind: "clear-overrides", lineId });
        break;
      case "set_tolerance": {
        const v = num(i.value);
        if (v != null && v > 0 && v <= 1) ops.push({ kind: "tolerance", value: v });
        break;
      }
    }
  }

  return { result: { text: res.reply.text, proposals: ops.map((op) => ({ op, summary: describe(op, args.inputs) })) } };
}
