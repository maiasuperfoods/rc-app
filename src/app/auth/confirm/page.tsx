import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";

export const dynamic = "force-dynamic";
export const metadata = { title: "Continue · Renaissance Commerce", robots: { index: false } };

const STEPS: [string, string][] = [
  ["Choose your password", "Once, right after this page"],
  ["Confirm your brand", "About 2 minutes"],
  ["Connect your Shopify store", "About 2 minutes. You can skip it and come back"],
  ["Enter what one unit costs you", "About 5 minutes, and you see the most you can pay for a customer"],
];

/**
 * Where invite and reset links land. The token is only spent when the person presses the button,
 * so a mail scanner that opens the link does not use it up. Until then we do not know who this is,
 * which is why the page greets nobody by name.
 */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; next?: string }> }) {
  const sp = await searchParams;
  if (!sp.token_hash || !sp.type) redirect("/login?error=" + encodeURIComponent("That link is incomplete. Ask your coach for a new one."));
  const reset = sp.type === "recovery";
  const signIn = sp.type === "magiclink";
  const form = (
    <form method="post" action="/auth/confirm/go" className="mt-6">
      <input type="hidden" name="token_hash" value={sp.token_hash} />
      <input type="hidden" name="type" value={sp.type} />
      <input type="hidden" name="next" value={sp.next ?? (signIn ? "/" : "/auth/set-password")} />
      <button className="btn btn-primary w-full justify-center">{signIn ? "Sign in" : "Continue"}</button>
    </form>
  );
  if (signIn) {
    return (
      <AuthFrame>
        <h1 className="display text-3xl leading-9 mb-2">One click and you are in</h1>
        <p className="text-sm text-dim">This is the sign-in link you asked for. It works once.</p>
        {form}
      </AuthFrame>
    );
  }
  if (reset) {
    return (
      <AuthFrame>
        <h1 className="display text-3xl leading-9 mb-2">Choose a new password</h1>
        <p className="text-sm text-dim">Continue to set it. This link works once. If it has already been used, the sign-in page can email you a fresh one.</p>
        {form}
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      aside={
        <>
          <div className="label text-gold-soft">The next 10 minutes</div>
          <ol className="mt-3 space-y-3">
            {STEPS.map(([title, sub], i) => (
              <li key={title} className="flex gap-3">
                <span className="h-6 w-6 shrink-0 rounded-full border border-line-strong grid place-items-center text-xs text-dim">{i + 1}</span>
                <span>
                  <span className="block text-sm text-ink">{title}</span>
                  <span className="block text-xs text-mute">{sub}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      }
    >
      <div className="label text-gold-soft">You have been invited</div>
      <h1 className="display text-4xl leading-10 mt-2">Welcome. Your brand is ready for you.</h1>
      <p className="text-sm text-dim mt-3">Your coach has set up your workspace. Setup takes about 10 minutes and you can stop and come back at any point.</p>
      {form}
      <p className="text-xs text-mute mt-4">This link works once. If it has expired or was already used, the sign-in page can email you a fresh one.</p>
    </AuthFrame>
  );
}
