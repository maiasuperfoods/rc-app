import type { CallPrep, Commitment } from "@/lib/calc/checks";

const fmtDue = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

function Commitments({ title, items, empty }: { title: string; items: Commitment[]; empty: string }) {
  return (
    <div>
      <div className="label mb-2">{title}{items.length ? ` · ${items.length} open` : ""}</div>
      {items.length === 0 ? (
        <p className="text-sm text-mute">{empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {items.slice(0, 5).map((c, i) => (
            <li key={i} className="text-sm flex gap-2">
              <span className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${c.overdue ? "bg-bad" : "bg-line-strong"}`} aria-hidden />
              <span className="text-dim">
                {c.text} <span className={`whitespace-nowrap text-xs ${c.overdue ? "text-bad" : "text-mute"}`}>{c.dueOn ? `${c.overdue ? "overdue since" : "due"} ${fmtDue(c.dueOn)}` : "no date"}</span>
              </span>
            </li>
          ))}
          {items.length > 5 && <li className="text-xs text-mute pl-3.5">and {items.length - 5} more</li>}
        </ul>
      )}
    </div>
  );
}

/**
 * Prep for the next coaching call, the same for both people on it: what moved most since the last
 * call, what is still open, and what that suggests talking about. Built from the numbers by fixed
 * rules (see buildCallPrep), so student and coach read identical lines.
 */
export function CallPrepCard({ prep, mine, theirs, audience, nextCall, lastCall, studentName }: { prep: CallPrep; mine: Commitment[]; theirs: Commitment[]; audience: "student" | "coach"; nextCall: string | null; lastCall: string | null; studentName?: string }) {
  const when = nextCall ? new Date(nextCall).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : null;
  const who = audience === "coach" ? (studentName ?? "the student") : null;
  return (
    <section className="card mb-4" aria-label="Call prep">
      <div className="px-5 py-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-line">
        <div>
          <span className="label text-gold-soft">Call prep</span>{" "}
          <span className="text-sm text-ink">{when ? `Next call ${when}` : audience === "coach" ? "No next call booked" : "No call booked yet"}</span>
        </div>
        <div className="text-xs text-mute">{lastCall ? `Last call ${fmtDue(lastCall)}` : "No completed call on record"}</div>
      </div>

      <div className="grid lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-line">
        <div className="p-5">
          <div className="label mb-2">Suggested agenda</div>
          <ol className="space-y-2">
            {prep.agenda.map((a, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="h-5 w-5 shrink-0 rounded-full border border-line-strong grid place-items-center text-[11px] text-dim">{i + 1}</span>
                <span className="text-ink">{a}</span>
              </li>
            ))}
          </ol>

          <div className="label mt-5 mb-2">Biggest changes{prep.changes.length ? "" : " · none to show"}</div>
          {prep.changes.length === 0 ? (
            <p className="text-sm text-mute">{prep.since ? "Nothing moved by more than 3%." : "Two complete weeks of store data are needed before changes can be shown."}</p>
          ) : (
            <ul className="space-y-2">
              {prep.changes.map((c) => (
                <li key={c.label} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-dim">{c.label} <span className="text-mute">{c.from} → {c.to}</span></span>
                  <span className={`tabular-nums whitespace-nowrap ${c.good == null ? "text-dim" : c.good ? "text-good" : "text-bad"}`}>{c.pct > 0 ? "▲" : "▼"} {Math.abs(c.pct * 100).toFixed(0)}%</span>
                </li>
              ))}
            </ul>
          )}
          {prep.since && <p className="text-xs text-mute mt-2">{prep.since}.</p>}
        </div>

        <div className="p-5 space-y-5">
          <Commitments title={audience === "coach" ? `What ${who} committed to` : "What you committed to"} items={mine} empty={audience === "coach" ? "Nothing open on their side." : "Nothing open on your side."} />
          <Commitments title={audience === "coach" ? "What the team owes them" : "What your coach owes you"} items={theirs} empty="Nothing open." />
        </div>
      </div>
    </section>
  );
}
