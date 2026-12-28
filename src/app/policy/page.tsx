import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Privacy policy · Renaissance Commerce",
  description: "What the Renaissance Commerce app reads from a connected Shopify store, what it stores, who can see it, and how to have it deleted.",
};

/*
 * Every statement on this page is checked against the code, because Shopify's reviewers compare
 * it with the app's requested scopes and its compliance webhooks, and a merchant may hold us to
 * it. When something here changes in the code — a scope, a processor, what a webhook deletes —
 * this page changes in the same commit:
 *
 *   scopes                     shopify.app.toml, SHOPIFY_SCOPE_LIST in src/lib/integrations/shopify.ts
 *   what a webhook deletes     src/app/api/webhooks/shopify/route.ts
 *   what the AI features send  src/lib/davinci.ts, src/lib/spend-copilot.ts, src/lib/llm.ts
 */

const UPDATED = "28 December 2026";
const CONTACT = process.env.SUPPORT_EMAIL ?? "admin@renaissancecommerce.com";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-10 scroll-mt-8">
      <h2 className="display text-xl mb-3">{title}</h2>
      <div className="space-y-3 text-sm text-dim leading-relaxed [&_strong]:text-ink [&_strong]:font-medium [&_li]:pl-1">{children}</div>
    </section>
  );
}

const CONTENTS: [string, string][] = [
  ["summary", "In short"],
  ["who", "Who we are"],
  ["store", "What we read from your Shopify store"],
  ["never", "What we never collect"],
  ["given", "Information you give us"],
  ["use", "How we use it"],
  ["ai", "AI features"],
  ["access", "Who can see your data"],
  ["providers", "Service providers"],
  ["location", "Where your data is stored"],
  ["retention", "How long we keep it, and deletion"],
  ["shoppers", "Requests from your customers"],
  ["rights", "Your rights"],
  ["security", "Security"],
  ["changes", "Changes and contact"],
];

export default function PolicyPage() {
  return (
    <main className="min-h-screen px-5 py-12">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center gap-3 mb-10">
          <Logo className="h-8 w-8" />
          <div className="wordmark text-cream">
            Ren<span className="text-gold italic">ai</span>ssance <span className="text-dim text-xs tracking-[0.2em] uppercase">Commerce</span>
          </div>
        </div>

        <h1 className="display text-3xl mb-2">Privacy policy</h1>
        <p className="text-sm text-mute mb-8">Last updated {UPDATED}</p>

        <nav aria-label="Contents" className="mb-10 rounded-lg border border-line p-4">
          <div className="label mb-2">Contents</div>
          <ol className="grid gap-1 sm:grid-cols-2 text-sm list-decimal pl-5">
            {CONTENTS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-dim hover:text-gold-soft">
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="summary" title="In short">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              The app has <strong>read-only</strong> access to your store. It cannot create, change or delete anything in it.
            </li>
            <li>
              It reads orders, products and inventory to calculate your margins, cash forecast and stock cover. It does <strong>not</strong> collect your customers&apos; names, email addresses,
              phone numbers, addresses, payment details or browsing activity.
            </li>
            <li>What we store about your store is totals and averages, not records about individual shoppers.</li>
            <li>We do not sell your data, use it for advertising, or share it with other merchants.</li>
            <li>Uninstalling the app deletes our access to your store immediately, and everything we derived from it within 48 hours of Shopify&apos;s erasure request.</li>
          </ul>
        </Section>

        <Section id="who" title="Who we are">
          <p>
            Renaissance Commerce inc. (&ldquo;Renaissance Commerce&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) operates the Renaissance Commerce app and the platform at{" "}
            <strong>app.renaissancecommerce.com</strong>. The platform is a private analytics and coaching service for merchants enrolled in our ecommerce coaching program.
          </p>
          <p>This policy covers:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Merchants</strong> who install the app or use the platform. For your account and the information you give us, we are the data controller.
            </li>
            <li>
              <strong>Your customers</strong>, whose orders are counted in your reports. For their data you are the controller and we act as your processor, handling it only to provide
              the service to you and only as this policy describes.
            </li>
          </ul>
        </Section>

        <Section id="store" title="What we read from your Shopify store">
          <p>When you install the app, Shopify grants it the following read-only permissions, and these are the only store permissions the app requests:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Orders from the most recent 60 days</strong> — order totals, refunds, dates and the products and quantities on each order. We use these for revenue, average
              order value, refund rate, cost of goods sold, and how your results change over time. We keep the daily totals we compute, so your history builds up from the day you
              connect.
            </li>
            <li>
              <strong>Products and variants</strong> — titles, SKUs and unit costs, used for margin per product.
            </li>
            <li>
              <strong>Inventory</strong> — quantities on hand, used for the stock planner and reorder forecast.
            </li>
            <li>
              <strong>A customer identifier and order count attached to each order</strong> — used only to tell a first-time buyer from a returning one and to group orders into monthly
              cohorts. The identifier is a number Shopify assigns; it does not tell us who the customer is.
            </li>
          </ul>
          <p>We also read basic store settings, such as your store&apos;s name, domain, currency and time zone, so that figures are shown correctly.</p>
          <p>
            Shopify&apos;s permission screen describes each permission by everything it could give access to — for example, that order data can include customer details and the
            device or browser used to place an order. The app requests only the fields listed on this page and never asks Shopify for those details.
          </p>
        </Section>

        <Section id="never" title="What we never collect">
          <p>
            We do not request, receive or store your customers&apos; <strong>names, email addresses, phone numbers, shipping or billing addresses, payment details, or device and browsing
            activity</strong>. The customer identifier described above is used while a report is being calculated and is never saved: what we keep is the resulting totals, such as the
            number of new customers on a given day or a cohort&apos;s average spend.
          </p>
          <p>We hold no permission to write to your store, so we cannot change products, orders, prices, inventory, customers or settings.</p>
        </Section>

        <Section id="given" title="Information you give us">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Account details</strong> — your name and email address, used to sign you in and contact you about your account.
            </li>
            <li>
              <strong>Figures you enter</strong> — product costs, suppliers, offers, forecast assumptions, daily ad spend, brand notes and similar inputs.
            </li>
            <li>
              <strong>Connected services you choose to add</strong> — if you connect an advertising, analytics or support tool, we read your own account in it to show your results. We
              store the access key you provide, encrypted.
            </li>
            <li>
              <strong>Coaching program records</strong>, for enrolled members — call bookings, notes and recordings of coaching calls you take part in, the action items agreed on them,
              and your progress. Coaching calls are recorded only with your knowledge, and recordings are used only to prepare your notes and action items.
            </li>
            <li>
              <strong>Questions you ask the app&apos;s AI features</strong>, and the conversations that result.
            </li>
          </ul>
        </Section>

        <Section id="use" title="How we use it">
          <p>We use the information above only to:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>calculate and show your reports, forecasts and recommendations;</li>
            <li>run the coaching program you are enrolled in;</li>
            <li>keep the platform secure, diagnose problems and keep it working; and</li>
            <li>contact you about your account, including service and security notices.</li>
          </ul>
          <p>
            We <strong>do not sell</strong> your data or your customers&apos; data. We do not use it for advertising, we do not share it with other merchants, and we do not combine it
            with data from other stores.
          </p>
        </Section>

        <Section id="ai" title="AI features">
          <p>Some features use AI models provided by Anthropic. Here is exactly what each one sends:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Weekly business review commentary</strong> — your aggregated weekly figures.
            </li>
            <li>
              <strong>The spending tracker assistant</strong> — your request, plus aggregated spend, return-on-ad-spend and cash figures from your forecast.
            </li>
            <li>
              <strong>Da Vinci, the study assistant</strong> — your question, recent turns of the same conversation, and excerpts from our course material.
            </li>
            <li>
              <strong>Coaching call summaries</strong>, for enrolled members — the transcript of the coaching call, to draft notes and action items.
            </li>
          </ul>
          <p>
            None of these ever includes data about your individual customers; we do not hold any to send. Anthropic does not use content sent through its commercial API to train its
            models. AI features are included with your account at no extra charge.
          </p>
        </Section>

        <Section id="access" title="Who can see your data">
          <p>
            Your data is visible to <strong>you</strong> and to the <strong>Renaissance Commerce coaches</strong> assigned to your program, who use it to prepare and run your coaching
            sessions. Coaches can view your store figures but cannot change them.
          </p>
          <p>
            <strong>Your Da Vinci conversations are visible only to you</strong> — not to coaches and not to anyone else on your account.
          </p>
          <p>
            No merchant can see another merchant&apos;s data. This separation is enforced by the database itself on every request, not only by the interface. Our staff access
            production data only to operate and support the platform.
          </p>
        </Section>

        <Section id="providers" title="Service providers">
          <p>We use the following providers to run the platform. Each processes data only on our instructions and only for the purpose listed:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Supabase</strong> — database and sign-in.
            </li>
            <li>
              <strong>Vercel</strong> — application hosting.
            </li>
            <li>
              <strong>Anthropic</strong> — the AI features described above.
            </li>
            <li>
              <strong>Resend</strong> — account and service emails, such as sign-in links and weekly reviews.
            </li>
            <li>
              <strong>Fireflies.ai</strong> — recording and transcribing coaching calls, for enrolled members.
            </li>
            <li>
              <strong>Cal.com</strong> — booking coaching calls, for enrolled members.
            </li>
            <li>
              <strong>Stripe</strong> — payment for the coaching program. Card details are handled by Stripe and never reach us.
            </li>
            <li>
              <strong>Triple Whale, Lifetimely, Meta and Commslayer</strong> — only if you choose to connect them, and only to read your own account.
            </li>
          </ul>
        </Section>

        <Section id="location" title="Where your data is stored">
          <p>
            Our database is hosted in the <strong>European Union (Ireland)</strong>, and the application runs in the same region. Some of the providers above are based in the United
            States, so data they handle may be processed there. Where that happens, we rely on the providers&apos; data processing terms, including the European Commission&apos;s
            standard contractual clauses where they apply.
          </p>
        </Section>

        <Section id="retention" title="How long we keep it, and deletion">
          <p>We keep your data while your account is active and your store is connected.</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>When you uninstall the app</strong>, we delete our access token for your store immediately and stop reading from it.
            </li>
            <li>
              <strong>48 hours after an uninstall</strong>, Shopify sends us an erasure request, and we delete everything derived from your store: products, variants, inventory, daily
              figures and cohorts. Figures you entered yourself, such as costs and forecast assumptions, stay with your account so your work is not lost, until you ask us to delete
              your account.
            </li>
            <li>
              <strong>You can delete any Da Vinci conversation yourself</strong>, at any time, from inside the app.
            </li>
            <li>
              <strong>You can ask us to delete your account and all associated data</strong> by writing to the address below. We complete deletion within 30 days and confirm it to you.
            </li>
          </ul>
        </Section>

        <Section id="shoppers" title="Requests from your customers">
          <p>
            If one of your customers asks you for a copy of their data, or asks for it to be erased, Shopify forwards that request to us automatically. Because we hold no information
            that identifies an individual customer, there is nothing to return and nothing to erase. We record every request we receive, and we will confirm the outcome to you in
            writing on request.
          </p>
        </Section>

        <Section id="rights" title="Your rights">
          <p>
            Depending on where you live — including under the GDPR, the UK GDPR and California&apos;s CCPA — you may have the right to access the personal information we hold about you,
            to correct it, to have it deleted, to restrict or object to how we use it, and to receive it in a portable format. You can exercise any of these by writing to the address
            below. We respond within 30 days, and we will not treat you differently for doing so.
          </p>
          <p>If you are in the EU or UK and are unhappy with how we have handled your data, you can also complain to your local data protection authority.</p>
        </Section>

        <Section id="security" title="Security">
          <p>
            All traffic to and from the platform is encrypted in transit. Access keys for your store and connected services are encrypted at rest (AES-256-GCM), with the encryption key
            held separately from the database, and are never shown again after you save them. Every request from Shopify is verified cryptographically before we act on it. Access to
            production systems is limited to the staff who operate the platform.
          </p>
          <p>If we become aware of a breach that affects your data, we will notify you without undue delay.</p>
        </Section>

        <Section id="changes" title="Changes and contact">
          <p>
            The platform is for businesses and is not directed at anyone under 18. If we change this policy in a way that affects how we handle your data, we will email account holders
            before the change takes effect and update the date at the top of this page.
          </p>
          <p>
            Questions, requests and complaints:{" "}
            <a className="text-gold-soft hover:underline" href={`mailto:${CONTACT}`}>
              {CONTACT}
            </a>
          </p>
        </Section>

        <p className="text-xs text-mute border-t border-line pt-6">Renaissance Commerce inc. · app.renaissancecommerce.com</p>
      </div>
    </main>
  );
}
