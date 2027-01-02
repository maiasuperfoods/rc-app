import Link from "next/link";
import { requireCoach } from "@/lib/data";
import { buildSnapshot, type TenantSnapshot } from "@/lib/snapshot";
import { pc, pcConfigured } from "@/lib/pc/client";
import { roster } from "@/lib/pc/queries";
import { num, type RosterRow } from "@/lib/pc/types";
import { Pill, fmtMoney, fmtPct, timeAgo } from "@/components/ui";
import { pctChange } from "@/lib/calc/wbr";
import { weeklyChecks, type Check } from "@/lib/calc/checks";

export const metadata = { title: "Student success · Renaissance Commerce" };

const STAGE = { grind: "Grind", validation: "Validation", acceleration: "Acceleration", expansion: "Expansion" } as const;
const STALE_HOURS = 36;
type Health = "off" | "watch" | "on" | "none";

interface Row {
  key: string;
  href: string;
  name: string;
  brand: string | null;
  stage: string | null;
  snap: TenantSnapshot | null;
  student: RosterRow | null;
  goal: number | null;
  kpis: Check[];
  health: Health;
  reasons: string[];
}

function judge(s: TenantSnapshot | null, st: RosterRow | null, k: Check[]): { health: Health; reasons: string[] } {
  const reasons: string[] = [];
  const misses = k.filter((x) => x.state === "miss");
  const judged = k.filter((x) => x.state !== "na").length;
  const broken = s?.integrations.filter((i) => i.connected && i.lastError).length ?? 0;
  const last = s?.integrations.filter((i) => i.connected).map((i) => i.lastSyncAt).filter(Boolean).sort().pop() ?? null;
  const stale = Boolean(last) && Date.now() - new Date(last!).getTime() > STALE_HOURS * 3600000;
  for (const x of misses) reasons.push(x.id === "revenue" ? `Revenue ${x.detail.toLowerCase()}` : x.id === "limit" ? `Cost per new customer over the limit: ${x.detail}` : x.id === "profit" ? "Losing money after ads" : `Only ${x.detail} the 85% rule`);
  if (st?.overdueActions) reasons.push(`${st.overdueActions} commitment${st.overdueActions === 1 ? "" : "s"} overdue`);
  if (broken) reasons.push(`${broken} connection${broken === 1 ? "" : "s"} broken`);
  else if (stale) reasons.push(`Data last updated ${timeAgo(last)}`);
  if (st && st.status === "active" && !st.nextCall) reasons.push("No next call booked");
  if (!s) return { health: "none", reasons: ["Not on the platform yet"] };
  if (judged === 0) return { health: "none", reasons: reasons.length ? reasons : ["No numbers yet: nothing connected or entered"] };
  const health: Health = misses.length >= 2 || misses.some((x) => x.id === "limit" || x.id === "profit") ? "off" : reasons.length ? "watch" : "on";
  return { health, reasons };
}

/** Weekly revenue, oldest to newest, drawn small. Decorative: the figures beside it say the same thing. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-xs text-mute">—</span>;
  const max = Math.max(...values, 1);
  const w = 84, h = 24;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className={up ? "text-good" : "text-bad"}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const HEALTH: Record<Health, { label: string; tone: "bad" | "warn" | "good" | "mute"; order: number }> = {
  off: { label: "Off track", tone: "bad", order: 0 },
  watch: { label: "Watch", tone: "warn", order: 1 },
  on: { label: "On track", tone: "good", order: 2 },
  none: { label: "No data", tone: "mute", order: 3 },
};

async function goals(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const { data } = await pc().from("pc_intake").select("student_id,answers");
    for (const r of data ?? []) {
      const g = num((r.answers as Record<string, unknown> | null)?.goal_90d);
      if (g) out.set(r.student_id, g);
    }
  } catch {
    // Goals are a nice-to-have on this page; without them the column shows a dash.
  }
  return out;
}

export default async function StudentSuccessPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireCoach();
  const coaching = pcConfigured() && !ctx.demo;
  const [snaps, students, goalBy] = await Promise.all([
    Promise.all(ctx.tenants.map((t) => buildSnapshot(ctx.db, t))),
    coaching ? roster().catch(() => [] as RosterRow[]) : Promise.resolve([] as RosterRow[]),
    coaching ? goals() : Promise.resolve(new Map<string, number>()),
  ]);
  const byStudent = new Map(snaps.filter((s) => s.tenant.pcStudentId).map((s) => [s.tenant.pcStudentId!, s]));
  const make = (key: string, href: string, name: string, snap: TenantSnapshot | null, student: RosterRow | null): Row => {
    const k = weeklyChecks(snap);
    return { key, href, name, brand: snap && student ? snap.tenant.name : null, stage: snap ? STAGE[snap.tenant.stage] : null, snap, student, goal: student ? goalBy.get(student.id) ?? null : null, kpis: k, ...judge(snap, student, k) };
  };
  const all: Row[] = [
    // Only students still in the program: someone who has left is not a success to manage.
    ...students.filter((st) => st.status === "active" || byStudent.has(st.id)).map((st) => { const snap = byStudent.get(st.id) ?? null; return make(st.id, snap ? `/admin/${snap.tenant.id}` : `/admin/pc/${st.id}`, `${st.first_name} ${st.last_name}`, snap, st); }),
    ...snaps.filter((s) => !s.tenant.pcStudentId).map((s) => make(s.tenant.id, `/admin/${s.tenant.id}`, s.tenant.name, s, null)),
  ].sort((a, b) => HEALTH[a.health].order - HEALTH[b.health].order || (b.snap?.week.metrics.revenue ?? 0) - (a.snap?.week.metrics.revenue ?? 0));

  const count = (h: Health) => all.filter((r) => r.health === h).length;
  const show = (["off", "watch", "on", "none"] as Health[]).find((h) => h === sp.show) ?? null;
  const rows = show ? all.filter((r) => r.health === show) : all;
  const withData = all.filter((r) => r.snap && r.snap.daily.length > 0);
  const totalRev = withData.reduce((a, r) => a + r.snap!.week.metrics.revenue, 0);
  const prevRev = withData.reduce((a, r) => a + r.snap!.week.previous.revenue, 0);
  const revDelta = prevRev > 0 ? pctChange(totalRev, prevRev) : null;
  const judgedKpis = all.flatMap((r) => r.kpis).filter((k) => k.state !== "na");
  const hitRate = judgedKpis.length ? judgedKpis.filter((k) => k.state === "hit").length / judgedKpis.length : null;

  return (
    <div className="space-y-5">
      <header className="max-w-3xl">
        <div className="label text-gold-soft">Student success</div>
        <h1 className="display text-3xl leading-9 md:text-4xl md:leading-[2.75rem] mt-2">
          {all.length === 0 ? "No students yet" : count("off") ? `${count("off")} of ${all.length} students ${count("off") === 1 ? "is" : "are"} off track` : count("watch") ? `Nobody is off track. ${count("watch")} to watch` : "Every student with data is on track"}
        </h1>
        <p className="text-dim text-sm mt-2">Last complete week against the week before, for every student. Off track means cost per new customer is over their limit, they are losing money after ads, or two of the four checks are missed.</p>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(["off", "watch", "on", "none"] as Health[]).map((h) => (
          <Link key={h} href={show === h ? "/admin/success" : `/admin/success?show=${h}`} className={`card p-4 block transition ${show === h ? "border-gold" : "hover:border-line-strong"}`} aria-current={show === h ? "true" : undefined}>
            <div className="label">{HEALTH[h].label}</div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${h === "off" && count(h) ? "text-bad" : "text-ink"}`}>{count(h)}</div>
            <div className="text-xs text-mute mt-1">{show === h ? "Showing these. Click to show all" : "Click to show only these"}</div>
          </Link>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="label">Revenue across all students, last week</div>
          <div className="text-2xl font-bold mt-1 tabular-nums text-ink">{withData.length ? fmtMoney(totalRev) : "—"}</div>
          <div className="text-xs text-mute mt-1">{revDelta != null && Number.isFinite(revDelta) ? `${revDelta >= 0 ? "Up" : "Down"} ${Math.abs(revDelta * 100).toFixed(0)}% on the week before · ` : ""}{withData.length} of {all.length} students have store data</div>
        </div>
        <div className="card p-4">
          <div className="label">Checks hit across all students</div>
          <div className="text-2xl font-bold mt-1 tabular-nums text-ink">{hitRate != null ? fmtPct(hitRate) : "—"}</div>
          <div className="text-xs text-mute mt-1">{judgedKpis.filter((k) => k.state === "hit").length} of {judgedKpis.length} checks that could be judged</div>
        </div>
      </div>

      <section className="md:hidden space-y-3" aria-label="Students">
        {rows.length === 0 && <div className="card p-6 text-center text-mute">Nobody in this group.</div>}
        {rows.map((r) => {
          const s = r.snap;
          const has = Boolean(s && s.daily.length > 0);
          const m = s?.week.metrics;
          const limit = s?.ue.blended?.allowableCac ?? null;
          const d = has && m && s!.week.previous.revenue > 0 ? pctChange(m.revenue, s!.week.previous.revenue) : null;
          const hits = r.kpis.filter((k) => k.state === "hit").length;
          const judged = r.kpis.filter((k) => k.state !== "na").length;
          return (
            <Link key={r.key} href={r.href} className="card p-4 block active:bg-hover">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-ink font-medium truncate">{r.name}</div>
                  <div className="text-xs text-mute truncate">{[r.brand, r.stage].filter(Boolean).join(" · ") || "—"}</div>
                </div>
                <Pill tone={HEALTH[r.health].tone}>{HEALTH[r.health].label}</Pill>
              </div>
              <dl className="grid grid-cols-3 gap-2 mt-3">
                <div><dt className="text-[11px] text-mute">Revenue / wk</dt><dd className="text-ink font-semibold tabular-nums">{has && m ? fmtMoney(m.revenue) : "—"}</dd><dd className={`text-xs ${d == null ? "text-mute" : d >= 0 ? "text-good" : "text-bad"}`}>{d != null && Number.isFinite(d) ? `${d >= 0 ? "▲" : "▼"} ${Math.abs(d * 100).toFixed(0)}%` : " "}</dd></div>
                <div><dt className="text-[11px] text-mute">Per customer</dt><dd className={`font-semibold tabular-nums ${has && m && m.newCustomers && limit != null ? (m.ncpa > limit ? "text-bad" : "text-good") : "text-ink"}`}>{has && m && m.newCustomers ? fmtMoney(m.ncpa) : "—"}</dd><dd className="text-xs text-mute">{limit != null ? `limit ${fmtMoney(limit)}` : "no limit"}</dd></div>
                <div><dt className="text-[11px] text-mute">After ads</dt><dd className={`font-semibold tabular-nums ${has && m && m.contributionMargin <= 0 ? "text-bad" : "text-ink"}`}>{has && m ? fmtPct(m.contributionMarginPct) : "—"}</dd><dd className="text-xs text-mute">{has && m ? fmtMoney(m.contributionMargin) : " "}</dd></div>
              </dl>
              <div className="flex items-center gap-2 mt-3">
                <span className="flex items-center gap-1" role="img" aria-label={judged ? `${hits} of ${judged} checks hit` : "No checks could be judged"}>
                  {r.kpis.map((k) => <span key={k.id} className={`h-2.5 w-2.5 rounded-full ${k.state === "hit" ? "bg-good" : k.state === "miss" ? "bg-bad" : "border border-line-strong"}`} />)}
                </span>
                <span className="text-xs text-mute">{judged ? `${hits} of ${judged} checks hit` : "Not judged"}</span>
              </div>
              {r.reasons.length > 0 && <p className="text-sm text-dim mt-2">{r.reasons.slice(0, 2).join(". ")}.</p>}
            </Link>
          );
        })}
      </section>

      <section className="card hidden md:block" aria-label="Students table">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Student</th><th>Status</th><th>Checks</th><th className="num">Revenue / wk</th><th>12 weeks</th><th className="num">Cost per new customer</th><th className="num">Left after ads</th><th>90-day goal</th><th>Calls</th><th>Why</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={10} className="text-center text-mute py-8">Nobody in this group.</td></tr>}
              {rows.map((r) => {
                const s = r.snap; const st = r.student;
                const has = Boolean(s && s.daily.length > 0);
                const m = s?.week.metrics;
                const limit = s?.ue.blended?.allowableCac ?? null;
                const d = has && m && s!.week.previous.revenue > 0 ? pctChange(m.revenue, s!.week.previous.revenue) : null;
                const goalPct = r.goal && s && s.monthRevenue > 0 ? Math.min(1, s.monthRevenue / r.goal) : null;
                const hits = r.kpis.filter((k) => k.state === "hit").length;
                const judged = r.kpis.filter((k) => k.state !== "na").length;
                return (
                  <tr key={r.key} className="align-top">
                    <td>
                      <Link href={r.href} className="text-ink hover:text-gold-soft font-medium">{r.name}</Link>
                      <div className="text-xs text-mute">{[r.brand, r.stage].filter(Boolean).join(" · ") || "—"}</div>
                    </td>
                    <td><Pill tone={HEALTH[r.health].tone}>{HEALTH[r.health].label}</Pill></td>
                    <td>
                      <div className="flex items-center gap-1" role="img" aria-label={judged ? `${hits} of ${judged} checks hit` : "No checks could be judged"}>
                        {r.kpis.map((k) => (
                          <span key={k.label} title={`${k.label}: ${k.detail}`} className={`h-2.5 w-2.5 rounded-full ${k.state === "hit" ? "bg-good" : k.state === "miss" ? "bg-bad" : "border border-line-strong"}`} />
                        ))}
                      </div>
                      <div className="text-xs text-mute mt-1 whitespace-nowrap">{judged ? `${hits} of ${judged} hit` : "Not judged"}</div>
                    </td>
                    <td className="num whitespace-nowrap">
                      {has && m ? fmtMoney(m.revenue) : "—"}
                      {d != null && Number.isFinite(d) && <div className={`text-xs ${d >= 0 ? "text-good" : "text-bad"}`}>{d >= 0 ? "▲" : "▼"} {Math.abs(d * 100).toFixed(0)}%</div>}
                    </td>
                    <td>{has ? <Spark values={s!.history.map((w) => w.metrics.revenue)} /> : <span className="text-xs text-mute">—</span>}</td>
                    <td className="num whitespace-nowrap">
                      {has && m && m.newCustomers ? <span className={limit != null ? (m.ncpa > limit ? "text-bad" : "text-good") : ""}>{fmtMoney(m.ncpa)}</span> : "—"}
                      <div className="text-xs text-mute">{limit != null ? `limit ${fmtMoney(limit)}` : "no limit set"}</div>
                    </td>
                    <td className="num whitespace-nowrap">
                      {has && m ? <span className={m.contributionMargin > 0 ? "" : "text-bad"}>{fmtPct(m.contributionMarginPct)}</span> : "—"}
                      {has && m && <div className="text-xs text-mute">{fmtMoney(m.contributionMargin)}</div>}
                    </td>
                    <td className="min-w-32">
                      {r.goal ? (
                        <>
                          <div className="text-xs text-dim whitespace-nowrap">{s && s.monthRevenue > 0 ? fmtMoney(s.monthRevenue) : "—"} of {fmtMoney(r.goal)} / mo</div>
                          <div className="h-1.5 bg-hover rounded-full overflow-hidden mt-1"><div className={`h-full ${goalPct != null && goalPct >= 1 ? "bg-good" : "bg-gold"}`} style={{ width: `${(goalPct ?? 0) * 100}%` }} /></div>
                        </>
                      ) : <span className="text-xs text-mute">No goal on file</span>}
                    </td>
                    <td className="text-xs text-dim whitespace-nowrap">
                      {st ? (
                        <>
                          <div>Last: {st.lastCall ? timeAgo(st.lastCall) : "none"}</div>
                          <div className={st.nextCall ? "" : "text-warn"}>Next: {st.nextCall ? new Date(st.nextCall).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "not booked"}</div>
                        </>
                      ) : "—"}
                    </td>
                    <td className="text-xs text-dim min-w-56">{r.reasons.length ? r.reasons.slice(0, 3).join(". ") + "." : "Nothing to flag."}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-mute max-w-3xl">
        The four checks, left to right: revenue up on last week, cost per new customer inside the limit, money left after ads, every offer passes the 85% rule. Green is hit, red is missed, an empty circle means there is not enough data to judge. Hover a dot for the figure. The 90-day goal compares the last 30 days of store revenue with the monthly target from the student&apos;s intake.
      </p>
    </div>
  );
}
