"use client";
import { useState } from "react";
import { computeOfferEconomics } from "@/lib/calc/unit-economics";
import type { CostInputs, Offer, Sku, Upsell } from "@/lib/types";

const uid = () => `tmp-${Math.random().toString(36).slice(2, 9)}`;

/**
 * A sandbox on one offer: move price, units shipped or landed cost and see the most you can pay for
 * a customer change as you do. Nothing here is saved. "Add as a new offer" copies the price and
 * units into the offers table below, where the page's own Save keeps it.
 */
export function TryChange({ offers, skus, costs, upsells, targetMargin, currency, onAddOffer }: { offers: Offer[]; skus: Sku[]; costs: CostInputs; upsells: Upsell[]; targetMargin: number; currency: string; onAddOffer: (o: Offer) => void }) {
  const usable = offers.filter((o) => o.price > 0 && skus.some((s) => s.id === o.skuId));
  const [offerId, setOfferId] = useState((usable.find((o) => o.isDefault) ?? usable[0])?.id ?? "");
  const offer = usable.find((o) => o.id === offerId) ?? usable[0];
  const sku = offer ? skus.find((s) => s.id === offer.skuId) : undefined;
  const [edit, setEdit] = useState<{ for: string; price: number; units: number; landed: number } | null>(null);
  const [added, setAdded] = useState(false);
  const c = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "";
  const money = (n: number, d = 0) => `${n < 0 ? "−" : ""}${c}${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d })}`;

  // Cheap arithmetic, so it is simply recomputed on every render.
  const base = offer && sku ? computeOfferEconomics(offer, sku, costs, upsells, targetMargin) : null;
  // Edits belong to the offer they were made on; picking another offer starts from its own figures.
  const cur = offer && sku ? (edit && edit.for === offer.id ? edit : { for: offer.id, price: offer.price, units: offer.unitsShipped, landed: sku.landedCost }) : null;
  const now = offer && sku && cur ? computeOfferEconomics({ ...offer, price: cur.price, unitsShipped: cur.units }, { ...sku, landedCost: cur.landed }, costs, upsells, targetMargin) : null;

  if (!offer || !sku || !base || !now || !cur) return null;
  const changed = cur.price !== offer.price || cur.units !== offer.unitsShipped || cur.landed !== sku.landedCost;
  const set = (patch: Partial<typeof cur>) => { setAdded(false); setEdit({ ...cur, ...patch }); };
  const delta = now.allowableCac - base.allowableCac;
  const rule = costs.targetMarginRule || 0.85;
  const priceToPass = now.landedCogs / (1 - rule);
  const parts = [
    { label: "Product, landed", amt: now.landedCogs, cls: "bg-ink/70" },
    { label: "Shipping and packing", amt: now.fulfillment, cls: "bg-ink/45" },
    { label: "Payment fees", amt: now.processing, cls: "bg-ink/30" },
    { label: "Refunds and buffer", amt: now.refundsAndChargebacks + now.buffer, cls: "bg-ink/15" },
    { label: "Left to pay for the customer and keep", amt: Math.max(0, now.contributionBeforeAds), cls: "bg-gold" },
  ];
  const others = usable.filter((o) => o.id !== offer.id).map((o) => computeOfferEconomics(o, skus.find((x) => x.id === o.skuId)!, costs, upsells, targetMargin));
  const total = parts.reduce((a, p) => a + p.amt, 0) || 1;
  const slider = (label: string, value: number, min: number, max: number, step: number, show: string, on: (v: number) => void) => (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3"><span className="text-sm text-dim">{label}</span><span className="text-sm font-medium text-ink tabular-nums">{show}</span></span>
      <input type="range" className="w-full accent-[var(--gold)] mt-1" min={min} max={max} step={step} value={value} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );

  return (
    <section className="card" aria-label="Try a change">
      <div className="px-5 py-4 border-b border-line">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="label text-gold-soft">Profit per order · {offer.name}</div>
          {usable.length > 1 && (
            <label className="text-sm text-dim flex items-center gap-2">Offer
              <select className="input py-1.5 w-auto" value={offer.id} onChange={(e) => { setOfferId(e.target.value); setAdded(false); }}>
                {usable.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <h1 className="display text-2xl leading-8 md:text-3xl md:leading-9 mt-2">
          {now.allowableCac > 0 ? `You can pay up to ${money(now.allowableCac)} for a customer on this offer` : "This offer cannot pay for a customer and keep your margin"}
        </h1>
        <p className="text-sm text-dim mt-1.5">
          {now.passesRule
            ? `Gross margin is ${(now.grossMarginPct * 100).toFixed(1)}%, which passes the ${(rule * 100).toFixed(0)}% rule. Above ${money(now.breakEvenCac)} you lose money on the first order.`
            : `Gross margin is ${(now.grossMarginPct * 100).toFixed(1)}%, ${((rule - now.grossMarginPct) * 100).toFixed(1)} points short of the ${(rule * 100).toFixed(0)}% rule. A price of ${money(Math.ceil(priceToPass))} would pass at this cost.`}
        </p>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] divide-y lg:divide-y-0 lg:divide-x divide-line">
        <div className="p-5 space-y-4">
          <div>
            <div className="text-sm font-semibold text-ink">Try a change</div>
            <div className="text-xs text-mute">Drag anything. Nothing is saved until you say so.</div>
          </div>
          {slider("Price", cur.price, Math.max(1, Math.round(offer.price * 0.5)), Math.round(offer.price * 1.6) || 10, 1, money(cur.price), (v) => set({ price: v }))}
          {slider("Units shipped", cur.units, 1, Math.max(8, offer.unitsShipped * 2), 1, String(cur.units), (v) => set({ units: v }))}
          {slider("Landed cost per unit", cur.landed, 0, Math.max(1, Math.round(sku.landedCost * 2 * 100) / 100), 0.05, money(cur.landed, 2), (v) => set({ landed: Math.round(v * 100) / 100 }))}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" className="btn btn-primary" disabled={!changed || added || (cur.price === offer.price && cur.units === offer.unitsShipped)} onClick={() => { onAddOffer({ ...offer, id: uid(), name: `${offer.name} at ${money(cur.price)}`, price: cur.price, unitsShipped: cur.units, isDefault: false }); setAdded(true); }}>
              {added ? "Added below" : "Add as a new offer"}
            </button>
            <button type="button" className="btn btn-ghost" disabled={!changed} onClick={() => { setEdit(null); setAdded(false); }}>Back to current</button>
          </div>
          <p className="text-xs text-mute" aria-live="polite">
            {added ? "It is in the offers table below. Press Save there to keep it." : cur.landed !== sku.landedCost ? "A new landed cost is a target to negotiate. When your supplier agrees, change it in the products table below." : "Price and units can be added as a new offer. Your current offer is left as it is."}
          </p>
        </div>

        <div className="p-5">
          <dl className="grid grid-cols-3 gap-3">
            <div>
              <dt className="text-xs text-mute">Most you can pay for a customer</dt>
              <dd className="text-2xl font-bold tabular-nums text-ink mt-0.5">{money(now.allowableCac)}</dd>
              <dd className={`text-xs tabular-nums ${!changed || Math.abs(delta) < 0.5 ? "text-mute" : delta > 0 ? "text-good" : "text-bad"}`}>{!changed || Math.abs(delta) < 0.5 ? `Keeping ${(targetMargin * 100).toFixed(0)}% net margin` : `${delta > 0 ? "+" : "−"}${money(Math.abs(delta))} against today`}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">Break-even</dt>
              <dd className="text-2xl font-bold tabular-nums text-ink mt-0.5">{money(now.breakEvenCac)}</dd>
              <dd className="text-xs text-mute">Spend this and make nothing</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">Gross margin</dt>
              <dd className={`text-2xl font-bold tabular-nums mt-0.5 ${now.passesRule ? "text-good" : "text-bad"}`}>{(now.grossMarginPct * 100).toFixed(1)}%</dd>
              <dd className="text-xs text-mute">{now.passesRule ? "Passes" : "Fails"} the {(rule * 100).toFixed(0)}% rule</dd>
            </div>
          </dl>

          <div className="mt-5">
            <div className="text-sm font-semibold text-ink mb-2">Where each order&apos;s {money(cur.price)} goes</div>
            <div className="flex h-3 rounded-full overflow-hidden bg-hover" aria-hidden>
              {parts.map((p) => <div key={p.label} className={p.cls} style={{ width: `${(p.amt / total) * 100}%` }} />)}
            </div>
            <ul className="mt-3 space-y-1.5">
              {parts.map((p) => (
                <li key={p.label} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 text-dim"><span className={`h-2.5 w-2.5 rounded-sm ${p.cls}`} aria-hidden />{p.label}</span>
                  <span className="tabular-nums text-ink">{money(p.amt, 2)}</span>
                </li>
              ))}
            </ul>
            {others.length > 0 && (
              <div className="mt-4 pt-3 border-t border-line">
                <div className="text-sm font-semibold text-ink mb-1.5">Your other offers</div>
                <ul className="space-y-1">
                  {others.map((o) => (
                    <li key={o.offerId}>
                      <button type="button" className="w-full flex items-center justify-between gap-3 text-sm text-left py-1" onClick={() => { setOfferId(o.offerId); setAdded(false); }}>
                        <span className="text-dim">{o.offerName} at {money(o.price)}</span>
                        <span className={`tabular-nums ${o.passesRule ? "text-good" : "text-bad"}`}>{o.passesRule ? "Passes" : "Fails"} at {(o.grossMarginPct * 100).toFixed(1)}%</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {now.upsellContribution > 0 && <p className="text-xs text-mute mt-2">Includes {money(now.upsellContribution, 2)} expected from post-purchase upsells.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
