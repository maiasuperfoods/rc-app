import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";
import { TenantSwitcher } from "./tenant-switcher";
import { ThemeToggle, type Theme } from "./theme-toggle";
import { BottomTabs, CourseRail, SectionPages, SectionTabs } from "./top-nav";
import { sectionsFor } from "@/lib/nav";
import type { AppContext } from "@/lib/data";
import type { KbNavTree as KbNavTreeData } from "@/lib/kb";
import { KbProgressProvider } from "./kb/progress";

function Wordmark({ standalone }: { standalone: boolean }) {
  return (
    <Link href={standalone ? "/knowledge-base" : "/"} className="flex items-center gap-2.5 shrink-0 py-3">
      <Logo className="h-7 w-7" />
      <span className="leading-tight">
        <span className="block text-[0.95rem] wordmark text-cream">
          Ren<span className="text-gold italic">ai</span>ssance
        </span>
        <span className="hidden sm:block text-[0.55rem] tracking-[0.2em] text-dim uppercase">{standalone ? "Knowledge Base" : "Commerce"}</span>
      </span>
    </Link>
  );
}

function AccountMenu({ ctx, theme, showSettings }: { ctx: AppContext; theme: Theme; showSettings: boolean }) {
  return (
    <details className="relative md:ml-auto shrink-0 group">
      <summary className="btn btn-ghost list-none cursor-pointer max-w-[7rem] sm:max-w-[11rem] [&::-webkit-details-marker]:hidden" aria-label="Account and settings">
        <span className="truncate">{ctx.user.name || ctx.user.email}</span>
        {ctx.demo && <span className="pill pill-gold hidden sm:inline-flex">Demo</span>}
      </summary>
      <div className="absolute right-0 top-full mt-1 z-40 w-64 card p-2 shadow-lg">
        <div className="px-3 py-2 text-xs text-mute border-b border-line mb-1">
          <div className="truncate text-dim">{ctx.user.name}</div>
          <div className="truncate">{ctx.user.email}</div>
        </div>
        <Link href="/account" className="nav-link">
          My account
        </Link>
        {showSettings && (
          <Link href="/integrations" className="nav-link">
            Settings and connections
          </Link>
        )}
        <div className="px-1 py-1">
          <ThemeToggle initial={theme} />
        </div>
        {!ctx.demo && (
          <form action="/auth/signout" method="post">
            <button className="nav-link w-full text-left">Sign out</button>
          </form>
        )}
      </div>
    </details>
  );
}

export function Shell({ ctx, theme = "light", kb, kbDone = [], standalone = false, pendingReferrals = 0, children }: { ctx: AppContext; theme?: Theme; kb?: KbNavTreeData; kbDone?: string[]; standalone?: boolean; pendingReferrals?: number; children: ReactNode }) {
  const hasTenant = Boolean(ctx.tenant);
  const sections = standalone ? [] : sectionsFor({ isCoach: ctx.isCoach, isVa: ctx.isVa, hasTenant });
  return (
    <KbProgressProvider initial={kbDone} demo={ctx.demo}>
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-line bg-elev pt-[env(safe-area-inset-top)] sticky top-0 z-30 md:static">
          <div className="mx-auto max-w-[1400px] px-4 md:px-10 flex items-center gap-3 md:gap-5">
            <Wordmark standalone={standalone} />
            {!standalone && (
              <div className="flex-1 sm:flex-none sm:w-48 min-w-0">
                <TenantSwitcher tenants={ctx.tenants} activeId={ctx.tenant?.id ?? null} coach={ctx.isCoach} />
              </div>
            )}
            <SectionTabs sections={sections} />
            {!(standalone && ctx.demo) ? <AccountMenu ctx={ctx} theme={theme} showSettings={hasTenant && !standalone} /> : <div className="ml-auto"><ThemeToggle initial={theme} compact /></div>}
          </div>
        </header>
        <SectionPages sections={sections} pendingReferrals={pendingReferrals} />
        <div className="flex flex-1 min-w-0">
          <CourseRail kb={kb} always={standalone} />
          <main className="flex-1 min-w-0">
            <div className="mx-auto max-w-[1400px] px-4 py-6 md:px-10 md:py-8 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10">
              {!ctx.demo && ctx.isCoach && ctx.tenant && !ctx.canEdit && !standalone && (
                <div className="mb-5 rounded-md border border-gold/30 bg-gold-dim px-4 py-2.5 text-sm text-gold-soft">
                  Viewing <span className="font-medium">{ctx.tenant.name}</span> as a coach: read-only. Numbers come from the student&apos;s own data and connections.
                </div>
              )}
              {children}
            </div>
          </main>
        </div>
        {!standalone && <BottomTabs sections={sections} />}
      </div>
    </KbProgressProvider>
  );
}
