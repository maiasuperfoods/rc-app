"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { IntegrationStatus } from "@/lib/types";

type Provider = IntegrationStatus["provider"];
export interface LoadingSource { provider: Provider; progress: number }

const INFO: Partial<Record<Provider, { name: string; span: string; months: number | null }>> = {
  shopify: { name: "Shopify", span: "Orders, products and stock from the last 60 days", months: null },
  meta: { name: "Meta Ads", span: "Ad results, 24 months", months: 24 },
  triple_whale: { name: "Triple Whale", span: "Ad spend and new customers, 24 months", months: 24 },
  lifetimely: { name: "Lifetimely", span: "Repeat purchase, 24 months", months: 24 },
  commslayer: { name: "Commslayer", span: "Support tickets, 24 months", months: 24 },
};
const POLL_MS = 10_000;
const STALL_MS = 3 * 60_000;

interface Track { first: { at: number; p: number }; last: { at: number; p: number }; moved: number }

/** Minutes left for one source, from how fast its own progress moved while this page was open. */
function minutesLeft(t: Track | undefined): number | null {
  if (!t) return null;
  const dp = t.last.p - t.first.p;
  const dt = t.last.at - t.first.at;
  if (dp <= 0 || dt < POLL_MS) return null;
  return Math.max(1, Math.ceil(((1 - t.last.p) / (dp / dt)) / 60_000));
}

/**
 * History loading, one row per connected source, refreshed by itself every ten seconds.
 *
 * The time left is measured, not assumed: it appears once a source has been seen to move, and is
 * worked out from that source's own pace. Loading runs in a burst right after connecting and is
 * finished off by the nightly job, so a source that has not moved for three minutes says so
 * instead of showing a countdown that is not counting.
 */
export function HistoryProgress({ initial, compact = false }: { initial: LoadingSource[]; compact?: boolean }) {
  const router = useRouter();
  const [sources, setSources] = useState(initial);
  // Kept in state, not a ref, because the time left is drawn from it.
  const [view, setView] = useState<{ now: number; tracks: Partial<Record<Provider, Track>> }>({ now: 0, tracks: {} });
  const wasLoading = useRef(initial.some((s) => s.progress < 1));

  useEffect(() => {
    const seen = (list: LoadingSource[]) => {
      const at = Date.now();
      setView((v) => {
        const tracks = { ...v.tracks };
        for (const s of list) {
          const t = tracks[s.provider];
          if (!t) tracks[s.provider] = { first: { at, p: s.progress }, last: { at, p: s.progress }, moved: at };
          else if (s.progress > t.last.p) tracks[s.provider] = { first: t.first, last: { at, p: s.progress }, moved: at };
        }
        return { now: at, tracks };
      });
    };
    seen(initial);
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch("/api/integrations/status", { cache: "no-store" });
        if (!r.ok || !r.headers.get("content-type")?.includes("json") || stop) return;
        const j = (await r.json()) as { sources: { provider: Provider; progress: number | null }[] };
        const list = initial.map((s) => {
          const live = j.sources.find((x) => x.provider === s.provider);
          // A source that stops reporting progress has finished.
          return { provider: s.provider, progress: live ? (live.progress == null ? 1 : Math.min(1, live.progress)) : s.progress };
        });
        setSources(list);
        seen(list);
        if (wasLoading.current && list.every((s) => s.progress >= 1)) {
          wasLoading.current = false;
          router.refresh();
        }
      } catch {
        // A missed poll is not worth a message; the next one tries again.
      }
    };
    const id = setInterval(tick, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
    // The list of sources is fixed for the life of the panel; polling must not restart on re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loading = sources.filter((s) => s.progress < 1);
  const lefts = loading.map((s) => minutesLeft(view.tracks[s.provider]));
  const stalled = view.now > 0 && loading.length > 0 && loading.every((s) => view.now - (view.tracks[s.provider]?.moved ?? view.now) >= STALL_MS);
  const known = lefts.filter((m): m is number => m != null);
  const total = known.length === loading.length && known.length > 0 ? Math.max(...known) : null;
  const headline = loading.length === 0 ? "Your history has loaded" : stalled ? "Loading is paused and carries on overnight" : total != null ? `Loading your history. About ${total} minute${total === 1 ? "" : "s"} left` : "Loading your history";

  return (
    <section className={compact ? "" : "card p-5"} aria-label="History loading" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-ink font-medium">{headline}</div>
        <div className="text-xs text-mute">{loading.length ? "Updates by itself" : "Done"}</div>
      </div>
      <ul className="mt-3 space-y-3">
        {sources.map((s, i) => {
          const info = INFO[s.provider];
          if (!info) return null;
          const pct = Math.round(s.progress * 100);
          const done = s.progress >= 1;
          const left = done ? null : lefts[loading.findIndex((x) => x.provider === s.provider)];
          const months = info.months && !done ? `${Math.round(s.progress * info.months)} of ${info.months} months` : null;
          return (
            <li key={s.provider + i}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span>
                  <span className="text-ink">{info.name}</span> <span className="text-mute">· {info.span}</span>
                </span>
                <span className={`tabular-nums ${done ? "text-good" : "text-dim"}`}>
                  {done ? "Done" : [months, `${pct}%`, left != null && !stalled ? `about ${left} min left` : null].filter(Boolean).join(" · ")}
                </span>
              </div>
              <div className="h-1.5 bg-hover rounded-full overflow-hidden mt-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${info.name} history`}>
                <div className={`h-full ${done ? "bg-good" : "bg-gold"} transition-[width] duration-700`} style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-dim mt-3">
        {loading.length === 0
          ? "Every page now reads your own numbers."
          : stalled
            ? "Nothing is wrong. History loads in a burst right after you connect and the rest is finished by the nightly job. What has loaded is already in use."
            : total == null
              ? "You do not need to keep this page open. The time left appears here once loading has been seen to move."
              : "You do not need to keep this page open. Pages fill in as their data arrives."}
      </p>
    </section>
  );
}
