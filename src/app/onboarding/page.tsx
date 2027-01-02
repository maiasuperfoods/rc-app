import { redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import { Wizard } from "./wizard";
import { Logo } from "@/components/logo";
import { getTheme } from "@/lib/theme";
import { ThemeToggle } from "@/components/theme-toggle";
import { setupPrefill } from "@/lib/pc/setup";
import { TellCoach } from "./tell-coach";

export const dynamic = "force-dynamic";

function Bar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="px-5 md:px-8 py-4 border-b border-line flex items-center gap-3">
      <Logo className="h-7 w-7" />
      <span className="wordmark text-cream">
        Ren<span className="text-gold italic">ai</span>ssance <span className="text-dim text-xs tracking-[0.2em] uppercase ml-1">Commerce</span>
      </span>
      <div className="ml-auto flex items-center gap-3 text-sm text-dim">{children}</div>
    </header>
  );
}

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ new?: string; step?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.demo && ctx.isCoach && !ctx.tenant) redirect("/admin");
  if (ctx.isVa && !ctx.tenant) redirect("/admin/referrals");
  const theme = await getTheme();

  // Signed in, but no coach has linked this email to a brand. Nothing here can be fixed by the
  // person alone, so say exactly who can fix it and what to tell them.
  if (!ctx.demo && !ctx.tenant) {
    return (
      <div className="min-h-screen">
        <Bar>
          <span className="hidden sm:inline">{ctx.user.email}</span>
          <form action="/auth/signout" method="post"><button className="underline underline-offset-2 hover:text-ink">Sign out</button></form>
        </Bar>
        <main className="max-w-2xl mx-auto px-5 py-12">
          <div className="label text-gold-soft">You are signed in</div>
          <h1 className="display text-4xl leading-10 mt-2">This email is not linked to a brand yet</h1>
          <p className="text-dim mt-3">
            Nothing is wrong with your account. Nobody has added <span className="text-ink">{ctx.user.email}</span> to a brand, or you were invited with a different email.
          </p>
          <div className="card divide-y divide-line mt-7">
            <div className="p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-56 flex-1">
                <div className="text-ink font-medium">Tell your coach</div>
                <p className="text-sm text-mute mt-1">Sends the coaching team this address and a note that you are waiting. You get in the next time you open this page after they add you.</p>
              </div>
              <TellCoach />
            </div>
            <div className="p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-56 flex-1">
                <div className="text-ink font-medium">You were invited with another email</div>
                <p className="text-sm text-mute mt-1">Sign out and use the address the invite was sent to.</p>
              </div>
              <form action="/auth/signout" method="post"><button className="btn btn-ghost">Use another email</button></form>
            </div>
            <div className="p-5">
              <div className="text-ink font-medium">You work for a brand owner</div>
              <p className="text-sm text-mute mt-1">Ask them to have their coach add your email to the brand.</p>
            </div>
          </div>
          <p className="text-xs text-mute mt-4">This page checks again each time you open it, so there is nothing to refresh.</p>
        </main>
      </div>
    );
  }

  const startNew = sp.new === "1" || !ctx.tenant;
  const t = startNew ? null : ctx.tenant;
  const [integrations, skus, offers, costs, prefill] = t
    ? await Promise.all([ctx.db.integrations(t.id), ctx.db.skus(t.id), ctx.db.offers(t.id), ctx.db.costInputs(t.id), ctx.demo ? null : setupPrefill(t.pcStudentId)])
    : [[], [], [], null, null];
  const asked = Number(sp.step);
  const initialStep = !t ? 1 : Number.isInteger(asked) && asked >= 0 ? asked : 0;
  const firstName = ctx.user.name?.trim().split(/\s+/)[0] || null;

  return (
    <div className="min-h-screen">
      <Bar><ThemeToggle initial={theme} compact /></Bar>
      <div className="max-w-4xl mx-auto px-5 py-8 md:py-10">
        <Wizard key={t?.id ?? "new"} tenant={t} integrations={integrations} skus={skus} offers={offers} costs={costs} demo={ctx.demo} firstName={firstName} initialStep={initialStep} prefill={prefill} />
      </div>
    </div>
  );
}
