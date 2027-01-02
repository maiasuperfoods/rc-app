"use client";

import { Logo } from "@/components/logo";

/**
 * Anything that throws while rendering lands here instead of a blank page. The message stays
 * generic on purpose — an error from the database or an integration can carry details that don't
 * belong in front of a merchant. Only the reference Next.js assigns is shown, so a coach can match
 * the report to the server log. This is a client boundary, so it builds its own frame rather than
 * using AuthFrame, which is an async server component.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen grid place-items-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <Logo className="h-9 w-9" />
          <div className="wordmark text-cream text-lg">Ren<span className="text-gold italic">ai</span>ssance <span className="text-dim text-xs tracking-[0.2em] uppercase">Commerce</span></div>
        </div>
        <div className="card p-6 md:p-7">
          <div className="label text-gold-soft">This page did not load</div>
          <h1 className="display text-3xl leading-9 mt-2">Something broke on our side, not yours</h1>
          <p className="text-sm text-dim mt-3">Trying again usually sorts it. What you had already saved is still saved. Only this page is affected; the rest of the app still works.</p>
          <div className="flex flex-wrap gap-2 mt-6">
            <button onClick={reset} className="btn btn-primary">Try again</button>
            {/* A full page load on purpose: client-side navigation out of a broken tree can carry the broken state with it. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="btn btn-ghost">Go to Today</a>
          </div>
          <p className="text-xs text-mute mt-6 pt-4 border-t border-line">
            If it keeps happening, tell your coach what you were doing{error.digest ? " and give them this reference: " : "."}
            {error.digest && <span className="text-ink font-mono select-all">{error.digest}</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
