import Link from "next/link";
import type { Streak } from "@/lib/calc/checks";

const DOT = { hit: "bg-good", miss: "bg-bad", na: "border border-line-strong" } as const;
const WORD = { hit: "hit", miss: "missed", na: "not judged" } as const;

function run(s: Streak): { text: string; tone: string } {
  if (s.state === "na") return { text: "Not enough data yet", tone: "text-mute" };
  if (s.weeks == null) return s.state === "hit" ? { text: "Passing now", tone: "text-good" } : { text: "Not passing now", tone: "text-bad" };
  if (s.state === "miss") return { text: "Missed this week", tone: "text-bad" };
  return { text: s.weeks === 1 ? "1 week running" : `${s.weeks} weeks running`, tone: "text-good" };
}

/**
 * The student's weekly scorecard: the same four checks their coach sees on Student success, each
 * with how many weeks in a row it has been hit and a trail of the last eight weeks.
 */
export function Scorecard({ streaks, weekLabel }: { streaks: Streak[]; weekLabel: string }) {
  const judged = streaks.filter((s) => s.state !== "na");
  const hits = judged.filter((s) => s.state === "hit").length;
  return (
    <section className="card" aria-label="Your scorecard">
      <div className="px-5 py-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-line">
        <div className="label">Your scorecard · {weekLabel}</div>
        <div className="text-sm text-dim">{judged.length ? `${hits} of ${judged.length} checks hit` : "No checks could be judged yet"}</div>
      </div>
      <ul className="divide-y divide-line">
        {streaks.map((s) => {
          const r = run(s);
          return (
            <li key={s.id} className="px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className={`h-3 w-3 rounded-full shrink-0 ${DOT[s.state]}`} aria-hidden />
              <div className="flex-1 min-w-52">
                <div className="text-ink">{s.label}</div>
                <div className="text-sm text-mute">{s.detail}</div>
              </div>
              {s.trail.length > 1 && (
                <div className="flex items-center gap-1" role="img" aria-label={`Last ${s.trail.length} weeks, oldest first: ${s.trail.map((t) => WORD[t.state]).join(", ")}`}>
                  {s.trail.map((t) => (
                    <span key={t.weekStart} title={`Week of ${t.weekStart}: ${WORD[t.state]}`} className={`h-2 w-2 rounded-full ${DOT[t.state]}`} />
                  ))}
                </div>
              )}
              <div className={`sm:w-36 text-sm sm:text-right tabular-nums ${r.tone}`}>{r.text}</div>
            </li>
          );
        })}
      </ul>
      <div className="px-5 py-3 text-xs text-mute border-t border-line">
        Your coach sees these same four checks. Earlier weeks are judged against the limit you have today. Your limit and offers are set in <Link href="/unit-economics" className="underline underline-offset-2">Profit per order</Link>.
      </div>
    </section>
  );
}
