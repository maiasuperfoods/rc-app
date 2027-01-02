"use client";

import { useActionState, useState } from "react";
import { emailSignInLink, signInWithPassword } from "./actions";

/**
 * Sign-in starts with the email link, because it needs nothing remembered and it is also how an
 * expired invite or reset link is replaced. The password form is one click away.
 */
export function LoginForm({ next, expired = false }: { next?: string | null; expired?: boolean }) {
  const [mode, setMode] = useState<"link" | "password">("link");
  const [link, sendLink, sending] = useActionState(emailSignInLink, {});
  const [pw, signIn, signingIn] = useActionState(signInWithPassword, {});

  if (mode === "link" && link.sent) {
    return (
      <div>
        <div className="rounded-lg bg-good-dim text-good text-sm px-3 py-2.5">Check {link.sent}</div>
        <p className="text-sm text-dim mt-3">If that address has an account, a sign-in link is on its way. It works once. Open it on this device and you are in.</p>
        <p className="text-xs text-mute mt-3">Nothing after two minutes? Check spam, then ask again. We send at most one a minute. Coaches sign in with their password instead.</p>
        <form action={sendLink} className="mt-4 flex flex-wrap gap-2">
          <input type="hidden" name="email" value={link.sent} />
          {next && <input type="hidden" name="next" value={next} />}
          <button className="btn btn-ghost" disabled={sending}>{sending ? "Sending…" : "Send it again"}</button>
          <button type="button" className="btn btn-ghost" onClick={() => setMode("password")}>Use a password instead</button>
        </form>
      </div>
    );
  }

  if (mode === "link") {
    return (
      <form action={sendLink} className="space-y-3">
        {next && <input type="hidden" name="next" value={next} />}
        <label className="block">
          <span className="label block mb-1.5">Email</span>
          <input className="input" type="email" name="email" required autoComplete="email" placeholder="you@yourbrand.com" />
        </label>
        {link.error && <div className="text-xs text-bad" role="alert">{link.error}</div>}
        <button className="btn btn-primary w-full justify-center" disabled={sending}>{sending ? "Sending…" : expired ? "Email me a fresh link" : "Email me a sign-in link"}</button>
        <button type="button" className="btn btn-ghost w-full justify-center" onClick={() => setMode("password")}>Use a password instead</button>
        <p className="text-xs text-mute text-center pt-1">Coaches sign in with their password.</p>
      </form>
    );
  }

  return (
    <form action={signIn} className="space-y-3">
      {next && <input type="hidden" name="next" value={next} />}
      <label className="block">
        <span className="label block mb-1.5">Email</span>
        <input className="input" type="email" name="email" required autoComplete="email" placeholder="you@yourbrand.com" />
      </label>
      <label className="block">
        <span className="label block mb-1.5">Password</span>
        <input className="input" type="password" name="password" required autoComplete="current-password" />
      </label>
      {pw?.error && <div className="text-xs text-bad" role="alert">{pw.error}</div>}
      <button className="btn btn-primary w-full justify-center" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}</button>
      <button type="button" className="btn btn-ghost w-full justify-center" onClick={() => setMode("link")}>Email me a sign-in link instead</button>
      <p className="text-xs text-mute text-center pt-1">Forgot your password? The email link signs you in without it.</p>
    </form>
  );
}
