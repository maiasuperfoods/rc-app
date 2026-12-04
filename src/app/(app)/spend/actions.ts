"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { runForecast } from "@/lib/calc/forecast";
import { buildTracker } from "@/lib/calc/spend-tracker";
import { applyOps, describe, proposeSpendChanges, type Op, type Proposal } from "@/lib/spend-copilot";
import { resolveAnthropicKey } from "@/lib/integrations/anthropic";
import type { SpendActual, SpendState } from "@/lib/types";

async function editable() {
  const ctx = await getContext({ requireTenant: true });
  if (!ctx.canEdit) throw new Error("Coaches can view this brand but not change it. Only the student can edit their data.");
  return { ...ctx, tenantId: ctx.tenant!.id };
}

const clean = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : n);

export async function saveSpendActuals(rows: SpendActual[]) {
  const { db, tenantId } = await editable();
  await db.saveSpendActuals(
    tenantId,
    rows.map((r) => ({ date: r.date, lineId: r.lineId, spend: clean(r.spend), ncRevenue: clean(r.ncRevenue), note: r.note ?? null })),
  );
  revalidatePath("/spend");
  revalidatePath("/");
}

export async function saveSpendSettings(state: SpendState) {
  const { db, tenantId } = await editable();
  await db.saveSpendState(tenantId, {
    tolerance: Math.min(1, Math.max(0.01, state.tolerance || 0.1)),
    targetRoas: Object.fromEntries(Object.entries(state.targetRoas ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0)),
  });
  revalidatePath("/spend");
}

/** Loads everything the copilot needs to reason about, fresh from the database. */
async function copilotContext() {
  const ctx = await getContext({ requireTenant: true });
  const tenantId = ctx.tenant!.id;
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 70 * 86400000).toISOString().slice(0, 10);
  const [inputs, actuals, state] = await Promise.all([ctx.db.forecastInputs(tenantId), ctx.db.spendActuals(tenantId, from), ctx.db.spendState(tenantId)]);
  if (!inputs) return null;
  const result = runForecast(inputs);
  return { ctx, tenantId, today, inputs, state, result, tracker: buildTracker({ inputs, result, actuals, state, today }) };
}

export async function askCopilot(request: string, history: { role: "user" | "assistant"; content: string }[]): Promise<{ text: string; proposals: Proposal[] }> {
  const c = await copilotContext();
  if (!c) return { text: "Set up your forecast first — I read your plan from it.", proposals: [] };
  const key = await resolveAnthropicKey(c.tenantId);
  const res = await proposeSpendChanges({ request, inputs: c.inputs, result: c.result, tracker: c.tracker, today: c.today, history, key });
  if (!res.result) return { text: `${res.error} Your numbers are untouched.`, proposals: [] };
  return res.result;
}

/**
 * Applies proposals the student accepted. The ops are re-described and re-applied here against
 * freshly loaded inputs, so what gets written is decided on the server from the op itself and
 * never from anything the browser sent along with it.
 */
export async function applyCopilotOps(ops: Op[]): Promise<{ applied: string[] }> {
  const { db, tenantId } = await editable();
  const [inputs, state] = await Promise.all([db.forecastInputs(tenantId), db.spendState(tenantId)]);
  if (!inputs) return { applied: [] };
  const result = runForecast(inputs);
  const next = applyOps(inputs, state, result, ops);
  await Promise.all([db.saveForecastInputs(tenantId, next.inputs), db.saveSpendState(tenantId, next.state)]);
  revalidatePath("/spend");
  revalidatePath("/forecast");
  revalidatePath("/");
  return { applied: ops.map((op) => describe(op, inputs)) };
}
