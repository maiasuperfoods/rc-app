import { getContext } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { SetupState } from "@/components/setup-state";
import { runForecast } from "@/lib/calc/forecast";
import { buildTracker } from "@/lib/calc/spend-tracker";
import { resolveAnthropicKey } from "@/lib/integrations/anthropic";
import { SpendDesk } from "./desk";

export const metadata = { title: "Spending Tracker" };

// A copilot answer runs well past the platform default, and being cut off mid-request is worse
// than waiting. 60s is the ceiling on this plan.
export const maxDuration = 60;

export default async function SpendPage() {
  const ctx = await getContext({ requireTenant: true });
  const t = ctx.tenant!;
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - 70 * 86400000).toISOString().slice(0, 10);

  const [saved, actuals, state, daily] = await Promise.all([
    ctx.db.forecastInputs(t.id),
    ctx.db.spendActuals(t.id, from),
    ctx.db.spendState(t.id),
    ctx.db.dailyMetrics(t.id, from),
  ]);

  // The tracker measures the brand against its own plan. Without a saved forecast there is no
  // plan to measure against, and inventing one would be worse than saying so.
  if (!saved) {
    return (
      <>
        <SetupState
          eyebrow="Daily spend · needs your forecast"
          title="Build your forecast once and this page fills itself in"
          body="This page holds no plan of its own. How much to spend each day, and what that spend has to return, is read straight from your forecast, so the two can never drift apart."
          options={[{ title: "Build your forecast", body: "Your store fills in how the business runs today. You add the cash you have and where you want ad spend to go.", href: "/forecast", label: "Open Forecast" }]}
          preview={["Today's spend target, and why it is that number", "Yesterday's spend against the plan", "A verdict for each day: scale, hold or cut back", "How the month is tracking against the forecast"]}
        />
      </>
    );
  }

  const result = runForecast(saved);
  const tracker = buildTracker({ inputs: saved, result, actuals, state, today });

  // What the connected store already knows, offered per day rather than written in. Ad spend is
  // blended across channels and new-customer revenue comes from Triple Whale; both are
  // brand-wide, so on a multi-line brand they are a cross-check rather than a per-line answer.
  const store = Object.fromEntries(
    daily.map((d) => [d.date, { spend: d.adSpend || null, ncRevenue: d.newCustomerRevenue ?? null }]),
  );

  return (
    <>
      <PageHeader
        title="Spending Tracker"
        subtitle="Each morning, enter what you actually spent yesterday and the new-customer revenue it brought in. The targets come from your forecast; the colour tells you whether to push, hold or pull back."
      />
      <SpendDesk
        tracker={tracker}
        store={store}
        state={state}
        today={today}
        canEdit={ctx.canEdit}
        hasAi={Boolean(ctx.demo ? null : await resolveAnthropicKey(t.id))}
        currency={t.currency}
      />
    </>
  );
}
