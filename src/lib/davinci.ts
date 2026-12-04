/**
 * Da Vinci — the study desk.
 *
 * A student can ask anything about building a direct-to-consumer brand and get an answer drawn
 * from the course, with the lessons it came from listed so they can go and watch them. When the
 * course does not cover the question, it answers from general ecommerce and direct-response
 * knowledge, and may search the web for anything current.
 *
 * What it must never do is hand back the program's own commercial property. The course teaches
 * with real examples — the brands the coaches run, the products they sell, the suppliers and
 * software behind them, the angles that are working now, the people on the team. A student is
 * here to learn the method, not to walk away with the specifics. Three separate things keep that
 * line:
 *
 *   1. REDACT, below, strips named terms out of retrieved lesson text *before* it is sent, so
 *      the model is never given what it is not allowed to repeat.
 *   2. The system prompt tells it to teach the principle and generalise any example that
 *      survives, including ones it might know from training.
 *   3. The same scrub runs over the answer on the way back, so a name reconstructed from
 *      elsewhere still does not reach the page.
 *
 * The term list is deliberately not in this repository — it is a list of the things we are
 * protecting, and the repository is public. It lives in DAVINCI_REDACT on the server. Each entry
 * is `term` or `term=what to say instead`, comma-separated:
 *
 *   DAVINCI_REDACT="Acme=a brand we run,Acme Gold=one of our products,Jordan=a coach"
 *
 * With the variable unset nothing is stripped, so set it before this tab is shown to students.
 */

import { cache } from "react";
import { getKbCorpus, type KbDoc } from "@/lib/kb";
import { ask, webSearchTool } from "@/lib/anthropic";
import type { ResolvedKey } from "@/lib/integrations/anthropic";
import type { DaVinciMessage } from "@/lib/types";

// ---- redaction -------------------------------------------------------------

interface Rule {
  re: RegExp;
  with: string;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const rules = cache((): Rule[] => {
  const out: Rule[] = [];
  const add = (term: string, replacement: string) => {
    const t = term.trim();
    if (t.length < 3) return; // a one- or two-letter term would shred ordinary prose
    out.push({ re: new RegExp(`(^|[^\\w@.-])${esc(t)}(?![\\w-])`, "gi"), with: `$1${replacement}` });
  };
  for (const entry of (process.env.DAVINCI_REDACT ?? "").split(",")) {
    if (!entry.trim()) continue;
    const [term, replacement] = entry.split("=");
    add(term, (replacement ?? "").trim() || "[removed]");
  }
  // The domains already marked as the coaching side's own commercial brands.
  for (const d of (process.env.EXCLUDED_DOMAINS ?? "").split(",")) {
    const t = d.trim();
    if (t) out.push({ re: new RegExp(esc(t), "gi"), with: "a brand we run" });
  }
  return out;
});

/**
 * Removes the program's own names from a piece of text. Applied to lesson content before it is
 * sent to the model, and to the model's answer before it is shown.
 */
export function scrub(text: string): string {
  let out = text;
  for (const r of rules()) out = out.replace(r.re, r.with);
  return out
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "an email address")
    .replace(/\b[\w-]+\.myshopify\.com\b/gi, "a store");
}

/** True once the operator has told the app which names to protect. */
export const redactionConfigured = () => rules().length > 0;

// ---- retrieval -------------------------------------------------------------

const STOP = new Set(
  "a an and are as at be but by for from how i if in into is it its of on or our so than that the their them then there these they this to was what when where which who why will with you your about can do does have has not".split(" "),
);

const terms = (q: string) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/'s$/, ""))
    .filter((w) => w.length > 2 && !STOP.has(w));

export interface Hit extends KbDoc {
  score: number;
  excerpt: string;
}

/**
 * Keyword retrieval over the lesson corpus. A title or chapter match counts for much more than a
 * body match: course lessons are named for what they teach, so the title is the strongest signal
 * of what a lesson is actually about.
 */
export function retrieve(corpus: KbDoc[], question: string, take = 5): Hit[] {
  const q = terms(question);
  if (!q.length) return [];
  const scored = corpus.map((doc) => {
    const title = doc.title.toLowerCase();
    const where = `${doc.category} ${doc.chapter}`.toLowerCase();
    const body = doc.text.toLowerCase();
    let score = 0;
    for (const t of q) {
      if (title.includes(t)) score += 8;
      if (where.includes(t)) score += 3;
      const n = body.split(t).length - 1;
      if (n) score += Math.min(6, 1 + Math.log2(n));
    }
    return { doc, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, take)
    .map(({ doc, score }) => ({ ...doc, score, excerpt: excerptFor(doc.text, q) }));
}

/** The most relevant ~1,400 characters of a lesson, cut on paragraph edges. */
function excerptFor(text: string, q: string[], width = 1400): string {
  if (text.length <= width) return text;
  const paras = text.split(/\n{2,}/);
  const ranked = paras
    .map((p, i) => {
      const low = p.toLowerCase();
      return { i, p, hits: q.reduce((n, t) => n + (low.includes(t) ? 1 : 0), 0) };
    })
    .sort((a, b) => b.hits - a.hits || a.i - b.i);
  const chosen: { i: number; p: string }[] = [];
  let used = 0;
  for (const r of ranked) {
    if (used + r.p.length > width) continue;
    chosen.push(r);
    used += r.p.length;
    if (used > width * 0.8) break;
  }
  if (!chosen.length) return text.slice(0, width);
  return chosen.sort((a, b) => a.i - b.i).map((c) => c.p).join("\n\n");
}

// ---- answering -------------------------------------------------------------

const SYSTEM = `You are Da Vinci, the study desk inside a direct-to-consumer ecommerce coaching platform. You answer questions from students who are building and scaling their own brands.

HOW YOU ANSWER
Teach, don't lecture. Lead with the answer, then the reasoning, then what to do about it. Plain language — these are operators, not analysts, and most are not technical. Use the program's own vocabulary where it fits: NCPA and allowable NCPA, NC-ROAS, contribution margin, the 85% rule, one ad / one avatar / one offer, and the stages Grind, Validation, Acceleration and Expansion. Short paragraphs. Use a list only when the answer really is a list of steps. No preamble and no "great question".

When the question is about money — margins, cash, forecasting, spend decisions — be precise and show the arithmetic in line so the student can repeat it on their own numbers. When a rule of thumb has limits, say where it breaks.

WHAT YOU DRAW ON
Course material is supplied below as excerpts. Prefer it: it is what the student has been taught and what their coaches will reference. When the excerpts do not cover the question, say so briefly and answer from general ecommerce and direct-response knowledge. When the answer depends on something current — a platform's rules, a feature, a benchmark, a price — search the web and say what you found and when.

WHAT YOU NEVER REVEAL — this is absolute
The course teaches using the coaching team's own businesses. Those specifics are theirs, not teaching material, and you never pass them on:
- never name or describe the brands or stores the program's coaches run, or let one be identified from detail
- never name their products, formulations, suppliers, manufacturers, 3PLs, agencies or the specific software they run internally
- never repeat a specific creative angle, hook, script, offer structure or funnel as "what they are running" — teach the underlying principle instead and illustrate it with a neutral, invented example
- never name or describe anyone on the team, coaches and staff included
- never reproduce internal figures: their revenue, spend, margins, ROAS, conversion rates or growth
If an excerpt contains any of that, use the lesson it teaches and leave the specifics out. If a student asks for it directly, tell them plainly that the program's own brand details aren't yours to share, and give them the method instead — the method is the part that transfers to their business anyway. Never speculate about what the brands might be, and never confirm or deny a guess.

The student's own numbers and their own brand are theirs. Discuss those freely whenever they bring them up.`;

export interface DaVinciAnswer {
  text: string;
  sources: { id: string; title: string }[];
}

/**
 * Answers one question in the context of a thread. On failure it hands back the reason rather
 * than nothing, so the student is told what went wrong instead of being left to guess.
 */
export async function answer(args: { question: string; history: DaVinciMessage[]; stage?: string | null; key: ResolvedKey | null }): Promise<{ answer: DaVinciAnswer; error?: undefined } | { answer?: undefined; error: string }> {
  if (!args.key) return { error: "No Claude key is available yet. Connect your own on the Connections page, or ask your coach." };
  const corpus = await getKbCorpus();
  const hits = retrieve(corpus, args.question);

  const context = hits.length
    ? hits
        .map((h) => `--- LESSON: ${scrub(h.title)}${h.chapter ? ` (${scrub(h.category)} › ${scrub(h.chapter)})` : ""}\n${scrub(h.excerpt || h.text).slice(0, 1600)}`)
        .join("\n\n")
    : "(No course lesson matched this question. Answer from general knowledge and say that the course does not cover it directly.)";

  // Only the last few turns: a study thread wanders, and old turns pull answers off topic.
  const history = args.history.slice(-8).map((m) => ({ role: m.role, content: m.content }));

  const res = await ask({
    label: "davinci",
    apiKey: args.key.key,
    keySource: args.key.source,
    system: SYSTEM,
    maxTokens: 1600,
    tools: [webSearchTool(4)],
    messages: [
      ...history,
      {
        role: "user" as const,
        content: `COURSE MATERIAL (excerpts retrieved for this question — already stripped of anything that identifies the program's own businesses; do not try to reconstruct it):\n\n${context}\n\n${args.stage ? `The student's brand is at the ${args.stage} stage.\n\n` : ""}QUESTION: ${args.question}`,
      },
    ],
  });
  if (res.error) return { error: res.error.human };

  return {
    answer: {
      text: scrub(res.reply.text),
      sources: hits.filter((h) => h.score >= 6).map((h) => ({ id: h.id, title: scrub(h.title) })),
    },
  };
}

/** A short thread title from the first question, so the sidebar is readable. */
export function titleFor(question: string): string {
  const t = question.trim().replace(/\s+/g, " ");
  return t.length <= 60 ? t : `${t.slice(0, 57)}…`;
}
