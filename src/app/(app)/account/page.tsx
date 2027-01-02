import Link from "next/link";
import { getContext } from "@/lib/data";
import { getTheme } from "@/lib/theme";
import { Pill } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { NameForm, OpenBrand, SignOutElsewhere } from "./forms";
import { InstallAppRow } from "@/components/install-app";

export const metadata = { title: "My account · Renaissance Commerce" };

const STAGE = { grind: "Grind", validation: "Validation", acceleration: "Acceleration", expansion: "Expansion" } as const;

function Row({ title, body, children }: { title: string; body: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-56 flex-1">
        <div className="text-ink">{title}</div>
        <div className="text-sm text-mute mt-0.5">{body}</div>
      </div>
      {children}
    </div>
  );
}

/** Everything about the person rather than the brand: who they are, how they sign in, which brands they can open. */
export default async function AccountPage() {
  const [ctx, theme] = await Promise.all([getContext(), getTheme()]);
  const role = ctx.isCoach ? "Coach" : ctx.isVa ? "Referral desk" : "Student";
  const mine = new Set(ctx.memberships.map((m) => m.tenantId));
  // A coach can open every brand; listing them all here would bury the page, and Coach > Students already does it.
  const brands = ctx.isCoach ? ctx.tenants.filter((t) => mine.has(t.id)) : ctx.tenants;

  return (
    <div className="space-y-5 max-w-3xl">
      <header>
        <div className="label text-gold-soft">My account</div>
        <h1 className="display text-3xl leading-9 md:text-4xl md:leading-[2.75rem] mt-2">{ctx.user.name}</h1>
        <p className="text-dim text-sm mt-2 flex flex-wrap items-center gap-2">
          {ctx.user.email} <Pill tone="mute">{role}</Pill> {ctx.demo && <Pill tone="gold">Demo</Pill>}
        </p>
      </header>

      <section className="card p-5" aria-label="Your details">
        <div className="label mb-3">Your details</div>
        <NameForm name={ctx.user.name} locked={ctx.demo ? "Nothing is saved in the demo." : ctx.isCoach ? "Your name is managed in Renaissance OS." : null} />
        <div className="mt-4">
          <span className="label block mb-1.5">Email</span>
          <div className="input bg-hover text-dim select-all">{ctx.user.email}</div>
          <span className="block text-xs text-mute mt-1">This is the address you sign in with. To change it, ask your coach: they move your brand to the new address.</span>
        </div>
      </section>

      <section className="card divide-y divide-line" aria-label="Signing in">
        <div className="px-5 py-3 label">Signing in</div>
        {!ctx.isCoach && <Row title="Email link" body="On the sign-in page, enter your email and we send a link that signs you in. Nothing to remember." />}
        <Row title="Password" body={ctx.isCoach ? "Your coach password. Changing it here changes it for Renaissance OS too." : "Optional if you use the email link. At least 10 characters."}>
          {!ctx.demo && <Link href="/auth/set-password" className="btn btn-ghost">Change password</Link>}
        </Row>
        <Row title="Other devices" body="Signs you out everywhere except this browser. Use it if you signed in on a computer that is not yours.">
          {!ctx.demo && <SignOutElsewhere />}
        </Row>
        <Row title="This device" body="You stay signed in here until you sign out.">
          {!ctx.demo && <form action="/auth/signout" method="post"><button className="btn btn-ghost">Sign out</button></form>}
        </Row>
      </section>

      <section className="card divide-y divide-line" aria-label="Your brands">
        <div className="px-5 py-3 label">Your brands</div>
        {brands.length === 0 && <Row title={ctx.isCoach ? "You are not a member of a brand yourself" : "No brand yet"} body={ctx.isCoach ? "As a coach you can open every student's brand from Coach, Students." : "Your coach adds you to your brand. It appears here once they have."} />}
        {brands.map((t) => (
          <Row key={t.id} title={t.name} body={<>{t.domain ? `${t.domain} · ` : ""}{STAGE[t.stage]} stage{t.id === ctx.tenant?.id ? " · open now" : ""}</>}>
            {t.id === ctx.tenant?.id ? <Link href="/integrations" className="btn btn-ghost">Settings and connections</Link> : <OpenBrand id={t.id} />}
          </Row>
        ))}
        {!ctx.isCoach && <div className="px-5 py-3 text-xs text-mute">Brands are added by your coach. Each brand keeps its own connections, numbers and Brand Book.</div>}
      </section>

      <section className="card" aria-label="Phone app">
        <InstallAppRow />
      </section>

      <section className="card" aria-label="Appearance">
        <Row title="Appearance" body="Light or dark. Remembered on this device.">
          <ThemeToggle initial={theme} />
        </Row>
      </section>

      <p className="text-xs text-mute">
        What we keep and why is in the <a href="/policy" className="underline underline-offset-2">privacy policy</a>.
      </p>
    </div>
  );
}
