import { getContext } from "@/lib/data";
import { SetupState } from "@/components/setup-state";
import { DEFAULT_CREATIVE_RULES } from "@/lib/types";
import { isoDate } from "@/lib/calc/wbr";
import { CreativeDashboard } from "./dashboard";

const ninetyDaysAgo = () => isoDate(new Date(Date.now() - 89 * 86400000));

export default async function CreativePage() {
  const ctx = await getContext({ requireTenant: true });
  const t = ctx.tenant!;
  const from = ninetyDaysAgo();
  const [rows, book, tasks, daily, integrations] = await Promise.all([ctx.db.adInsights(t.id, from), ctx.db.brandBook(t.id), ctx.db.creativeTasks(t.id), ctx.db.dailyMetrics(t.id, from), ctx.db.integrations(t.id)]);
  if (rows.length === 0) {
    return (
      <>
        <SetupState
          eyebrow="Creative board · no ads yet"
          title={integrations.some((i) => i.provider === "meta" && i.connected) ? "Meta is connected. Your ads appear here after the next sync" : "Connect Meta and your ads sort themselves into winners and losers"}
          body="The board reads each ad name to work out the angle, the avatar and the strategist, then judges every ad against your limit per new customer."
          options={[
            ...(integrations.some((i) => i.provider === "meta" && i.connected) ? [] : [{ title: "Connect Meta Ads", body: "About a minute. Read-only: we never change or pause an ad.", href: "/integrations#meta", label: "Connect Meta" }]),
            { title: "Name your ads so they can be read", body: "The naming convention lives in your Brand Book. Ads named that way sort themselves.", href: "/brand-book", label: "Open Brand Book" },
            { title: "Set your limit", body: "Winners and losers are judged against the most you can pay for a customer.", href: "/unit-economics", label: "Profit per order" },
          ]}
          preview={["Winners, ads still testing, and losers to turn off", "Hit rate by angle and by avatar", "Which strategist is finding winners", "Ads whose names cannot be read"]}
        />
      </>
    );
  }
  const hasPixel = integrations.some((i) => i.provider === "triple_whale" && i.connected) || rows.some((r) => r.ncPurchases > 0);
  return (
    <CreativeDashboard
      brandName={t.name}
      rows={rows}
      tasks={tasks}
      daily={daily.map((d) => ({ date: d.date, revenue: d.revenue, adSpend: d.adSpend, newCustomers: d.newCustomers }))}
      convention={book.adNamingConvention}
      strategists={Object.fromEntries((book.strategists ?? []).map((s) => [s.code, s.name]))}
      rules={book.creativeRules ?? DEFAULT_CREATIVE_RULES}
      hasPixel={hasPixel}
      timezone={t.timezone}
      canEditRules
    />
  );
}
