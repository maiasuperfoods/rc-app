import { getContext } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { UnitEconomicsEditor } from "./editor";
import { isoDate } from "@/lib/calc/wbr";

const thirtyDaysAgo = () => isoDate(new Date(Date.now() - 30 * 86400000));

export default async function UnitEconomicsPage() {
  const ctx = await getContext({ requireTenant: true });
  const t = ctx.tenant!;
  const from = thirtyDaysAgo();
  const [skus, products, costs, offers, upsells, opex, daily] = await Promise.all([
    ctx.db.skus(t.id),
    ctx.db.products(t.id),
    ctx.db.costInputs(t.id),
    ctx.db.offers(t.id),
    ctx.db.upsells(t.id),
    ctx.db.opex(t.id),
    ctx.db.dailyMetrics(t.id, from),
  ]);
  const monthRevenue = daily.reduce((a, d) => a + d.revenue, 0);
  const monthSpend = daily.reduce((a, d) => a + d.adSpend, 0);
  return (
    <>
      <PageHeader title="Profit per order" subtitle="What one order earns you, and so the most you can pay to win a customer. Every number traces to an input you can see below; hover a result for its formula." />
      <UnitEconomicsEditor skus={skus} products={products} costs={costs} offers={offers} upsells={upsells} opex={opex} monthRevenue={monthRevenue} monthSpend={monthSpend} currency={t.currency} />
    </>
  );
}
