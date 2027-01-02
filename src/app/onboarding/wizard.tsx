"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Field, Pill, fmtMoney, fmtPct } from "@/components/ui";
import { ShopifyConnect } from "@/components/shopify-connect";
import { HistoryProgress } from "@/components/history-progress";
import type { SetupPrefill } from "@/lib/pc/setup";
import type { CostInputs, IntegrationStatus, Offer, Sku, Tenant } from "@/lib/types";
import { createBrand, saveCostInputs, saveOffers, saveSkus, updateTenant } from "@/app/actions";
import { computeUnitEconomics } from "@/lib/calc/unit-economics";
import { finishLater } from "./actions";

const STEPS = ["Welcome", "Your brand", "Connect", "Your first number", "What happens next"] as const;
const STAGES: { v: Tenant["stage"]; label: string; hint: string }[] = [
  { v: "grind", label: "Grind", hint: "Up to about $20k a month. Finding the first winning ad." },
  { v: "validation", label: "Validation", hint: "$20k to $100k a month. Proving the offer pays for itself." },
  { v: "acceleration", label: "Acceleration", hint: "$100k to $500k a month. Scaling spend inside your limit." },
  { v: "expansion", label: "Expansion", hint: "Over $500k a month. New avatars, angles and products." },
];
const DEFAULT_COSTS: Omit<CostInputs, "tenantId"> = { outboundShippingPerOrder: 5.2, fulfillmentPerOrder: 2.1, fulfillmentPerUnit: 0.35, processingRate: 0.029, processingFixed: 0.3, bufferRate: 0.07, refundRate: 0.04, chargebackRate: 0.004, targetMarginRule: 0.85 };
const uid = () => `tmp-${Math.random().toString(36).slice(2, 9)}`;
const blankSku = (): Sku => ({ id: uid(), tenantId: "", productId: "", sku: "", variantTitle: "", shopifyVariantId: null, landedCost: 0, unitsPerPack: 1 });
const n = (v: string) => (v === "" ? 0 : Number(v));
const RETURN_TO = "/onboarding?step=2";

interface Props {
  tenant: Tenant | null;
  integrations: IntegrationStatus[];
  skus: Sku[];
  offers: Offer[];
  costs: CostInputs | null;
  demo: boolean;
  firstName: string | null;
  initialStep: number;
  prefill: SetupPrefill | null;
}

export function Wizard({ tenant, integrations, skus: s0, offers: o0, costs: c0, demo, firstName, initialStep, prefill }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 0), STEPS.length - 1));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const intake = prefill?.intake ?? null;
  const [brand, setBrand] = useState({
    name: tenant?.name ?? "",
    domain: tenant?.domain ?? intake?.storeUrl ?? "",
    stage: tenant?.stage ?? ("validation" as Tenant["stage"]),
    revenue: intake?.revenue30d != null ? String(intake.revenue30d) : "",
    spend: intake?.adSpend30d != null ? String(intake.adSpend30d) : "",
  });
  const intakeDate = intake?.answeredOn ? new Date(intake.answeredOn).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : null;
  const seeded = Boolean(intake) && (s0.length > 0 || o0.length > 0);
  const loadingSources = integrations.filter((i) => i.connected && i.backfillProgress != null && i.backfillProgress < 1).map((i) => ({ provider: i.provider, progress: i.backfillProgress ?? 0 }));
  const [skus, setSkus] = useState<Sku[]>(s0.length ? s0 : [blankSku()]);
  const [costs, setCosts] = useState<CostInputs>(c0 ?? { tenantId: "", ...DEFAULT_COSTS });
  const [offers, setOffers] = useState<Offer[]>(o0.length ? o0 : [{ id: uid(), tenantId: "", name: "", price: 0, skuId: "", unitsShipped: 1, isDefault: true }]);

  const suggestedStage = useMemo<Tenant["stage"] | null>(() => {
    const r = Number(brand.revenue);
    if (!r) return null;
    return r < 20000 ? "grind" : r < 100000 ? "validation" : r < 500000 ? "acceleration" : "expansion";
  }, [brand.revenue]);

  // Rows left blank are not saved. An offer with no product chosen ships the first product that has
  // a cost, which is what a one-product brand means.
  const keptSkus = useMemo(() => skus.filter((s) => s.landedCost > 0 || s.shopifyVariantId || s.sku), [skus]);
  const linkedOffers = useMemo(() => {
    const fallback = (keptSkus.find((s) => s.landedCost > 0) ?? keptSkus[0])?.id ?? "";
    return offers.filter((o) => o.name.trim() && o.price > 0).map((o) => ({ ...o, unitsShipped: Math.max(1, o.unitsShipped || 1), skuId: keptSkus.some((s) => s.id === o.skuId) ? o.skuId : fallback }));
  }, [offers, keptSkus]);
  const ue = useMemo(() => computeUnitEconomics({ offers: linkedOffers, skus: keptSkus, costs, upsells: [], opex: [] }), [linkedOffers, keptSkus, costs]);
  const ready = keptSkus.some((s) => s.landedCost > 0) && linkedOffers.length > 0;
  const firstOffer = ue.offers[0];
  const shopify = integrations.find((i) => i.provider === "shopify");

  const go = (i: number) => {
    setError(null);
    setStep(i);
    window.scrollTo({ top: 0 });
  };
  // Saves, then moves on. A failed save keeps the person on the step with a sentence about why.
  const run = (work: () => Promise<void>, then: () => void) =>
    start(async () => {
      setError(null);
      try {
        await work();
      } catch (e) {
        setError(e instanceof Error ? e.message : "That did not save. Try again.");
        return;
      }
      then();
    });

  const saveBrand = () =>
    run(
      async () => {
        if (!tenant) await createBrand({ name: brand.name, domain: brand.domain, stage: brand.stage });
        else await updateTenant({ name: brand.name, domain: brand.domain || null, stage: brand.stage });
        router.refresh();
      },
      () => go(2),
    );
  const saveNumbers = () =>
    run(
      async () => {
        await saveSkus(keptSkus);
        await saveCostInputs(costs);
        await saveOffers(linkedOffers);
      },
      () => go(4),
    );
  const finish = (dest: string) =>
    run(
      async () => {
        await updateTenant({ onboardingComplete: true });
      },
      () => {
        router.push(dest);
        router.refresh();
      },
    );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="text-sm text-dim">
          Step {step + 1} of {STEPS.length} · <span className="text-ink">{STEPS[step]}</span> · about 10 minutes in total
        </div>
        {tenant && step > 0 && step < STEPS.length - 1 && (
          <form action={finishLater}>
            <button className="text-sm text-dim underline underline-offset-2 hover:text-ink">Save and finish later</button>
          </form>
        )}
      </div>
      <ol className="grid grid-cols-5 gap-1.5 mb-8" aria-label="Setup progress">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i >= step} onClick={() => go(i)} className="block w-full text-left disabled:cursor-default" aria-current={i === step ? "step" : undefined}>
              <span className={`block h-1.5 rounded-full ${i <= step ? "bg-gold" : "bg-hover"}`} />
              <span className={`hidden sm:flex items-center gap-1 text-xs mt-1.5 ${i === step ? "text-ink" : "text-mute"}`}>
                {i < step && <Check size={11} className="text-good" />}
                {s}
              </span>
            </button>
          </li>
        ))}
      </ol>

      {error && <div className="rounded-md bg-bad-dim text-bad text-sm px-3 py-2 mb-4" role="alert">{error}</div>}

      {step === 0 && (
        <section className="card p-6 md:p-8">
          <h1 className="display text-4xl leading-10">{firstName ? `Welcome, ${firstName}.` : "Welcome."}</h1>
          <p className="text-dim mt-3 max-w-xl">
            {tenant ? `${tenant.name} is set up.` : "Let's set up your brand."} {intake ? "We already have your intake answers, so you only confirm them. " : ""}By the end of this you will know the most you can pay for a new customer, which is the number every ad decision comes back to.
          </p>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {[
              ["2 min", "Confirm your brand", "Name, website and roughly where you are"],
              ["2 min", "Connect Shopify", "Your numbers load by themselves. You can skip this and come back"],
              ["5 min", "See your first number", "Enter what one unit costs you and what you sell it for"],
            ].map(([time, title, sub]) => (
              <li key={title} className="py-3.5 flex items-center gap-4">
                <span className="label w-14 shrink-0 text-gold-soft">{time}</span>
                <span>
                  <span className="block text-ink">{title}</span>
                  <span className="block text-sm text-mute">{sub}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-4 mt-6">
            <button className="btn btn-primary" onClick={() => go(1)}>Start</button>
            <span className="text-xs text-mute">You can stop at any step. What you have saved stays saved.</span>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="card p-6 md:p-8">
          <h1 className="display text-3xl leading-9">{tenant ? "Is this still right?" : "Tell us about your brand"}</h1>
          <p className="text-dim text-sm mt-2">{intake ? `Filled in from the intake you completed${intakeDate ? ` (last updated ${intakeDate})` : ""}. Change anything that has moved.` : tenant ? "Your coach set this up when they invited you. Change anything that has moved." : "Two minutes. You can change all of it later."}</p>
          <div className="grid md:grid-cols-2 gap-4 mt-6">
            <Field label="Brand"><input className="input" value={brand.name} placeholder="Glowbright Labs" onChange={(e) => setBrand({ ...brand, name: e.target.value })} /></Field>
            <Field label="Website"><input className="input" value={brand.domain} placeholder="glowbrightlabs.com" onChange={(e) => setBrand({ ...brand, domain: e.target.value })} /></Field>
            <Field label="Revenue, last 30 days" hint="Only used to suggest your stage. Shopify replaces it once connected."><input className="input" type="number" inputMode="decimal" value={brand.revenue} placeholder="120000" onChange={(e) => setBrand({ ...brand, revenue: e.target.value })} /></Field>
            <Field label="Ad spend, last 30 days" hint="A rough figure is fine."><input className="input" type="number" inputMode="decimal" value={brand.spend} placeholder="45000" onChange={(e) => setBrand({ ...brand, spend: e.target.value })} /></Field>
          </div>
          <div className="mt-6">
            <div className="label mb-2">Your stage</div>
            {suggestedStage && suggestedStage !== brand.stage && (
              <div className="rounded-lg bg-gold-dim px-3 py-2 text-sm text-ink mb-2 flex flex-wrap items-center gap-2">
                That revenue puts you in {STAGES.find((s) => s.v === suggestedStage)?.label}.
                <button type="button" className="underline underline-offset-2 text-gold-soft" onClick={() => setBrand({ ...brand, stage: suggestedStage })}>Use it</button>
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-2" role="radiogroup" aria-label="Stage">
              {STAGES.map((s) => (
                <button key={s.v} type="button" role="radio" aria-checked={brand.stage === s.v} onClick={() => setBrand({ ...brand, stage: s.v })} className={`text-left rounded-lg border p-3 transition ${brand.stage === s.v ? "border-gold bg-gold-dim" : "border-line hover:border-line-strong"}`}>
                  <span className="block text-sm text-ink">{s.label}</span>
                  <span className="block text-xs text-mute">{s.hint}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-mute mt-2">Your stage decides where your roadmap starts.</p>
          </div>
          <Nav back={() => go(0)}>
            <button className="btn btn-primary" disabled={!brand.name.trim() || pending} onClick={saveBrand}>{pending ? "Saving…" : "Looks right"}</button>
          </Nav>
        </section>
      )}

      {step === 2 && (
        <section className="card p-6 md:p-8">
          <h1 className="display text-3xl leading-9">Connect Shopify</h1>
          <p className="text-dim text-sm mt-2 max-w-xl">You approve once in Shopify and come straight back here. We read orders, products and stock. We do not store customer names, emails or addresses.</p>

          <div className="mt-6 rounded-xl border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-ink font-medium">Shopify</div>
                <div className="text-sm text-mute">Unlocks the weekly brief, stock and real margins</div>
              </div>
              {shopify?.connected ? <Pill tone="good">Connected</Pill> : demo ? <Pill tone="mute">Off in the demo</Pill> : null}
            </div>
            {shopify?.connected ? (
              null
            ) : (
              !demo && <div className="mt-4"><ShopifyConnect returnTo={RETURN_TO} /></div>
            )}
          </div>

          <div className="mt-3 grid md:grid-cols-2 gap-3">
            <OtherSource name="Meta Ads" what="Unlocks the creative board: winners, fatigue and hit rate" status={integrations.find((i) => i.provider === "meta")} demo={demo} action={<a className="btn btn-ghost" href={`/api/integrations/meta/start?return=${encodeURIComponent(RETURN_TO)}`}>Connect</a>} />
            <OtherSource name="Triple Whale" what="Adds ad spend and cost per new customer. Optional" status={integrations.find((i) => i.provider === "triple_whale")} demo={demo} action={<a className="btn btn-ghost" href="/integrations#triple_whale">Add key</a>} />
          </div>
          {loadingSources.length > 0 && <div className="mt-3 rounded-xl border border-line p-4"><HistoryProgress initial={loadingSources} compact /></div>}
          <p className="text-xs text-mute mt-3">Every connection can be added later under your name, in Settings and connections. Profit per order works without any of them.</p>

          <Nav back={() => go(1)}>
            <button className={`btn ${shopify?.connected ? "btn-primary" : "btn-ghost"}`} onClick={() => go(3)}>{shopify?.connected ? "Continue" : "Do this later"}</button>
          </Nav>
        </section>
      )}

      {step === 3 && (
        <section className="grid lg:grid-cols-[1fr_20rem] gap-4 items-start">
          <div className="card p-6 md:p-8">
            <h1 className="display text-3xl leading-9">What does one unit cost you?</h1>
            <p className="text-dim text-sm mt-2">Landed cost is product plus inbound shipping and duties, for one unit. A rough number is fine and you can refine it later in Profit per order.</p>
            {seeded && <p className="text-sm text-ink bg-gold-dim rounded-lg px-3 py-2 mt-3">Your products and offers came from your intake. The one thing still missing is what each unit costs you.</p>}

            <div className="label mt-6 mb-2">Products</div>
            <div className="space-y-2">
              {skus.map((s, i) => (
                <div key={s.id} className="grid grid-cols-[1fr_5.5rem] sm:grid-cols-[1fr_8.5rem] gap-2">
                  <input className="input" aria-label="Product name" value={s.variantTitle} placeholder="Night Reset, 60 count" onChange={(e) => setSkus(skus.map((x, j) => (j === i ? { ...x, variantTitle: e.target.value } : x)))} />
                  <input className="input text-right" aria-label="Landed cost per unit" type="number" inputMode="decimal" step="0.01" value={s.landedCost || ""} placeholder="3.40" onChange={(e) => setSkus(skus.map((x, j) => (j === i ? { ...x, landedCost: n(e.target.value) } : x)))} />
                </div>
              ))}
            </div>
            <div className="flex justify-between text-xs text-mute mt-1.5">
              <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => setSkus([...skus, blankSku()])}>Add another product</button>
              <span>Cost per unit</span>
            </div>

            <div className="label mt-6 mb-2">What you sell</div>
            <div className="space-y-2">
              {offers.map((o, i) => (
                <div key={o.id} className="grid grid-cols-[1fr_4.75rem_3.75rem] sm:grid-cols-[1fr_6.5rem_6.5rem] gap-2">
                  <input className="input" aria-label="Offer name" value={o.name} placeholder="Buy 2 Get 2" onChange={(e) => setOffers(offers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <input className="input text-right" aria-label="Price" type="number" inputMode="decimal" value={o.price || ""} placeholder="89" onChange={(e) => setOffers(offers.map((x, j) => (j === i ? { ...x, price: n(e.target.value) } : x)))} />
                  <input className="input text-right" aria-label="Units shipped" type="number" inputMode="numeric" min={1} value={o.unitsShipped || ""} placeholder="4" onChange={(e) => setOffers(offers.map((x, j) => (j === i ? { ...x, unitsShipped: n(e.target.value) } : x)))} />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_4.75rem_3.75rem] sm:grid-cols-[1fr_6.5rem_6.5rem] gap-2 text-xs text-mute mt-1.5">
              <button type="button" className="underline underline-offset-2 hover:text-ink text-left" onClick={() => setOffers([...offers, { id: uid(), tenantId: "", name: "", price: 0, skuId: "", unitsShipped: 1, isDefault: false }])}>Add another offer</button>
              <span className="text-right">Price</span>
              <span className="text-right">Units<span className="hidden sm:inline"> shipped</span></span>
            </div>

            <details className="mt-6 rounded-lg border border-line">
              <summary className="cursor-pointer px-3 py-2.5 text-sm text-dim">Shipping, packing and refunds · filled in with typical figures</summary>
              <div className="grid md:grid-cols-3 gap-3 p-3 pt-0">
                <Field label="Shipping per order"><input className="input" type="number" inputMode="decimal" step="0.01" value={costs.outboundShippingPerOrder} onChange={(e) => setCosts({ ...costs, outboundShippingPerOrder: n(e.target.value) })} /></Field>
                <Field label="Pick and pack per order"><input className="input" type="number" inputMode="decimal" step="0.01" value={costs.fulfillmentPerOrder} onChange={(e) => setCosts({ ...costs, fulfillmentPerOrder: n(e.target.value) })} /></Field>
                <Field label="Refund rate, %"><input className="input" type="number" inputMode="decimal" step="0.1" value={Math.round(costs.refundRate * 1000) / 10} onChange={(e) => setCosts({ ...costs, refundRate: n(e.target.value) / 100 })} /></Field>
              </div>
            </details>

            <Nav back={() => go(2)}>
              <button type="button" className="btn btn-ghost" onClick={() => go(4)}>Skip for now</button>
              <button className="btn btn-primary" disabled={pending || !ready} onClick={saveNumbers}>{pending ? "Saving…" : "Save and continue"}</button>
            </Nav>
          </div>

          <aside className="card-elev p-5 lg:sticky lg:top-6" aria-live="polite">
            <div className="label text-gold-soft">Your first number</div>
            {ready && ue.blended ? (
              <>
                <p className="display text-3xl leading-9 mt-2">You can pay up to {fmtMoney(ue.blended.allowableCac)} for a new customer.</p>
                <p className="text-sm text-dim mt-2">That keeps a 20% net margin. Above {fmtMoney(ue.blended.breakEvenCac)} you lose money on the first order.</p>
                <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
                  <Row k="Your limit per new customer" v={fmtMoney(ue.blended.allowableCac, 2)} />
                  <Row k="Break-even" v={fmtMoney(ue.blended.breakEvenCac, 2)} />
                  {firstOffer && <Row k="Margin against the 85% rule" v={<span className={firstOffer.passesRule ? "text-good" : "text-bad"}>{fmtPct(firstOffer.grossMarginPct, 1)}</span>} />}
                </dl>
                {firstOffer && !firstOffer.passesRule && <p className="text-xs text-mute mt-2">Under 85%. A higher price or a lower landed cost closes the gap.</p>}
              </>
            ) : (
              <p className="text-sm text-dim mt-2">Enter one landed cost and one offer with a price. The most you can pay for a new customer appears here as you type.</p>
            )}
          </aside>
        </section>
      )}

      {step === 4 && (
        <section className="card p-6 md:p-8">
          <h1 className="display text-3xl leading-9">You are set up</h1>
          <p className="text-dim text-sm mt-2 max-w-xl">
            {ue.blended && ready ? `Your limit is ${fmtMoney(ue.blended.allowableCac)} per new customer. ` : "You skipped your costs, so your limit is not set yet. Profit per order is where you add them. "}
            Here is what happens from now on.
          </p>
          <ul className="mt-5 divide-y divide-line border-y border-line text-sm">
            <li className="py-3"><span className="text-ink">Today is your home page.</span> <span className="text-dim">It lists what needs you, most urgent first.</span></li>
            <li className="py-3"><span className="text-ink">Every Monday you get a weekly brief.</span> <span className="text-dim">{shopify?.connected ? "The first one arrives once your history has loaded." : "It starts the Monday after Shopify is connected."}</span></li>
            <li className="py-3"><span className="text-ink">If something stops syncing, you are told.</span> <span className="text-dim">So is your coach.</span></li>
          </ul>
          {prefill && (prefill.nextCall || prefill.bookingUrl) && (
            <div className="mt-5 rounded-xl border border-gold/50 p-4 flex flex-wrap items-center justify-between gap-3">
              {prefill.nextCall ? (
                <div>
                  <div className="text-ink font-medium">Your next coaching call is booked</div>
                  <div className="text-sm text-mute">{new Date(prefill.nextCall).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}{prefill.coach ? ` with ${prefill.coach}` : ""}. Your numbers will be open on the call.</div>
                </div>
              ) : (
                <>
                  <div className="min-w-56 flex-1">
                    <div className="text-ink font-medium">Book your first coaching call</div>
                    <div className="text-sm text-mute">45 minutes{prefill.coach ? ` with ${prefill.coach}` : ""}. Your coach will have your intake and your numbers open. Opens your booking page in a new tab.</div>
                  </div>
                  <a className="btn btn-secondary" href={prefill.bookingUrl!} target="_blank" rel="noreferrer">Pick a time</a>
                </>
              )}
            </div>
          )}
          <Nav back={() => go(3)}>
            <button className="btn btn-ghost" disabled={pending} onClick={() => finish("/coaching")}>Go to coaching</button>
            <button className="btn btn-primary" disabled={pending} onClick={() => finish("/")}>{pending ? "Opening…" : "Go to Today"}</button>
          </Nav>
        </section>
      )}
    </div>
  );
}

function Nav({ back, children }: { back: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mt-8">
      <button type="button" className="btn btn-ghost" onClick={back}>Back</button>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-dim">{k}</dt>
      <dd className="text-ink tabular-nums font-medium">{v}</dd>
    </div>
  );
}

function OtherSource({ name, what, status, demo, action }: { name: string; what: string; status?: IntegrationStatus; demo: boolean; action: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-4 flex items-center justify-between gap-3">
      <div>
        <div className="text-ink text-sm font-medium">{name}</div>
        <div className="text-xs text-mute">{what}</div>
      </div>
      {status?.connected ? <Pill tone="good">Connected</Pill> : demo ? <Pill tone="mute">Off in the demo</Pill> : action}
    </div>
  );
}
