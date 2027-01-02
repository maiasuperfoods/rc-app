import Link from "next/link";
import { getContext } from "@/lib/data";
import { buildSnapshot } from "@/lib/snapshot";
import { Card, PageHeader, Pill, Stat, fmtMoney, fmtNum } from "@/components/ui";
import { SimpleBars } from "@/components/charts";
import { InventoryInputs } from "./inputs";

export default async function InventoryPage() {
  const ctx = await getContext({ requireTenant: true });
  const t = ctx.tenant!;
  const [s, suppliers, spendPlan, skus] = await Promise.all([buildSnapshot(ctx.db, t), ctx.db.suppliers(t.id), ctx.db.spendPlan(t.id), ctx.db.skus(t.id)]);
  const cashTied = s.forecasts.reduce((a, f) => a + f.cashTiedUp, 0);
  const soonest = [...s.forecasts].filter((f) => f.stockoutDate).sort((a, b) => a.stockoutDate!.localeCompare(b.stockoutDate!))[0];

  return (
    <>
      <PageHeader title="Stock" subtitle="Demand is last-30-day sales from Shopify, scaled by your ad-spend plan. Reorder date = stock-out date − supplier lead time − 14 days of safety. The suggested PO covers lead time plus 90 days." />

      {s.forecasts.length === 0 ? (
        <div className="card-elev p-6 mb-5">
          <div className="label text-gold-soft">Stock · no levels yet</div>
          <div className="title text-xl mt-1.5">Stock levels arrive from Shopify after the first sync</div>
          <p className="text-dim text-sm mt-2 max-w-2xl">Add supplier lead times and your spend plan below now, so reorder dates are ready the moment stock arrives.</p>
          <Link href="/integrations#shopify" className="btn btn-primary mt-4">Connect Shopify</Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <Stat label="Cash tied up in stock" value={fmtMoney(cashTied)} formula="on hand × landed cost" />
            <Stat label="Next stock-out" value={soonest ? soonest.stockoutDate! : "90+ days"} tone={soonest?.reorderStatus === "overdue" ? "bad" : soonest?.reorderStatus === "soon" ? "warn" : "good"} hint={soonest?.variantTitle} />
            <Stat label="Spend plan vs now" value={`${s.forecasts[0]?.spendMultiplier.toFixed(2)}×`} hint="demand multiplier applied" />
            <Stat label="SKUs to reorder" value={s.forecasts.filter((f) => f.reorderStatus === "soon" || f.reorderStatus === "overdue").length} tone={s.forecasts.some((f) => f.reorderStatus === "overdue") ? "bad" : "neutral"} />
          </div>

          <section className="md:hidden space-y-3 mb-5" aria-label="Reorder plan">
            {s.forecasts.map((f) => {
              const tone = f.reorderStatus === "overdue" ? "bad" : f.reorderStatus === "soon" ? "warn" : f.reorderStatus === "ok" ? "good" : "mute";
              return (
                <div key={f.skuId} className={`card p-4 ${f.reorderStatus === "overdue" ? "border-bad/50" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><div className="text-ink font-medium">{f.variantTitle}</div><div className="text-xs text-mute">{f.skuCode}</div></div>
                    <Pill tone={tone}>{f.reorderStatus === "overdue" ? "Order now" : f.reorderStatus === "soon" ? "Order soon" : f.reorderStatus === "ok" ? "Covered" : "No sales data"}</Pill>
                  </div>
                  <p className="text-sm text-dim mt-2">{fmtNum(f.onHand)} on hand · {f.dailyVelocity.toFixed(0)} a day · {f.daysOfCover != null ? `${f.daysOfCover} days of cover` : "cover unknown"}{f.inboundTotal ? ` · ${fmtNum(f.inboundTotal)} on the way` : ""}</p>
                  <dl className="grid grid-cols-2 gap-3 mt-3">
                    <div><dt className="text-[11px] text-mute">Runs out</dt><dd className={`font-semibold tabular-nums ${f.reorderStatus === "overdue" ? "text-bad" : "text-ink"}`}>{f.stockoutDate ?? "90+ days"}</dd></div>
                    <div><dt className="text-[11px] text-mute">Order by</dt><dd className="font-semibold tabular-nums text-ink">{f.reorderByDate ?? "—"}</dd><dd className="text-xs text-mute">{f.leadTimeDays}-day lead time</dd></div>
                  </dl>
                  {f.suggestedPoQty > 0 && (f.reorderStatus === "overdue" || f.reorderStatus === "soon") && <div className="mt-3 rounded-lg bg-gold-dim px-3 py-2 text-sm text-ink">Plan an order of {fmtNum(f.suggestedPoQty)}{f.moq && f.suggestedPoQty === f.moq ? " (the minimum order)" : ""}</div>}
                </div>
              );
            })}
          </section>

          <Card title="Reorder plan" className="mb-5 hidden md:block">
            <div className="overflow-x-auto">
              <table className="table">
                <thead><tr><th>SKU</th><th className="num">On hand</th><th className="num">Inbound</th><th className="num">Units/day</th><th className="num">Days of cover</th><th>Stock-out</th><th>Reorder by</th><th className="num">Lead time</th><th className="num">Suggested PO</th><th>Status</th></tr></thead>
                <tbody>
                  {s.forecasts.map((f) => (
                    <tr key={f.skuId}>
                      <td><div>{f.variantTitle}</div><div className="text-xs text-mute">{f.skuCode}</div></td>
                      <td className="num">{fmtNum(f.onHand)}</td>
                      <td className="num">{fmtNum(f.inboundTotal)}</td>
                      <td className="num">{f.dailyVelocity.toFixed(1)} <span className="text-mute text-xs">({f.baseVelocity.toFixed(0)} now)</span></td>
                      <td className="num">{f.daysOfCover ?? "—"}</td>
                      <td>{f.stockoutDate ?? "beyond horizon"}</td>
                      <td>{f.reorderByDate ?? "—"}</td>
                      <td className="num">{f.leadTimeDays} d</td>
                      <td className="num font-medium">{f.suggestedPoQty ? fmtNum(f.suggestedPoQty) : "—"}{f.moq && f.suggestedPoQty === f.moq ? <span className="text-mute text-xs"> (MOQ)</span> : null}</td>
                      <td><Pill tone={f.reorderStatus === "overdue" ? "bad" : f.reorderStatus === "soon" ? "warn" : f.reorderStatus === "ok" ? "good" : "mute"}>{f.reorderStatus === "overdue" ? "Order now" : f.reorderStatus === "soon" ? "Order soon" : f.reorderStatus === "ok" ? "Covered" : "No sales data"}</Pill></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid md:grid-cols-2 gap-4 mb-5">
            {s.forecasts.slice(0, 4).map((f) => (
              <Card key={f.skuId} title={`${f.variantTitle} — projected stock by week`}>
                <SimpleBars data={f.weekly} x="week" y="endingOnHand" label="Units on hand" />
              </Card>
            ))}
          </div>
        </>
      )}

      <InventoryInputs suppliers={suppliers} spendPlan={spendPlan} skus={skus} currentMonthlySpend={s.monthSpend} />
    </>
  );
}
