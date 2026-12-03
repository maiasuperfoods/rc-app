"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Card } from "@/components/ui";
import { BookOpen, Loader2, MessageSquarePlus, Trash2 } from "lucide-react";
import { kbHref } from "@/lib/kb-href";
import type { DaVinciThread } from "@/lib/types";
import { askDaVinci, deleteThread } from "./actions";

const PROMPTS = [
  "What should my allowable NCPA be, and how do I work it out?",
  "My NC-ROAS dropped two weeks running — where do I start looking?",
  "How much cash do I need before I scale ad spend?",
  "Explain contribution margin like I've never seen a P&L",
  "When should I launch a second product instead of scaling the first?",
  "How do I know whether it's the creative or the offer that's broken?",
];

export function DaVinciChat({ threads: initial }: { threads: DaVinciThread[] }) {
  const [threads, setThreads] = useState(initial);
  const [activeId, setActiveId] = useState<string | null>(initial[0]?.id ?? null);
  const [input, setInput] = useState("");
  const [busy, start] = useTransition();
  const [pendingQuestion, setPending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const active = threads.find((t) => t.id === activeId) ?? null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [active?.messages.length, pendingQuestion]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    setPending(q);
    start(async () => {
      const { thread } = await askDaVinci(activeId, q);
      setThreads((ts) => [thread, ...ts.filter((t) => t.id !== thread.id)]);
      setActiveId(thread.id);
      setPending(null);
    });
  };

  const remove = (id: string) => {
    start(async () => {
      await deleteThread(id);
      setThreads((ts) => ts.filter((t) => t.id !== id));
      if (activeId === id) setActiveId(null);
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="space-y-1">
        <button
          className="btn btn-secondary w-full justify-start"
          onClick={() => {
            setActiveId(null);
            setInput("");
          }}
          disabled={busy}
        >
          <MessageSquarePlus size={15} strokeWidth={1.75} />
          New question
        </button>
        {threads.map((t) => (
          <div key={t.id} className="group flex items-center gap-1">
            <button
              className={`nav-link flex-1 min-w-0 text-left ${t.id === activeId ? "active" : ""}`}
              onClick={() => setActiveId(t.id)}
              disabled={busy}
            >
              <span className="truncate">{t.title}</span>
            </button>
            <button
              className="btn btn-ghost px-2 opacity-0 group-hover:opacity-100 focus:opacity-100"
              aria-label={`Delete ${t.title}`}
              onClick={() => remove(t.id)}
              disabled={busy}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </aside>

      <div className="space-y-4">
        <Card className="min-h-[22rem]">
          {!active && !pendingQuestion ? (
            <div className="space-y-4">
              <p className="text-sm text-dim">
                Ask in plain language. Da Vinci knows the course and will point you at the lessons behind its answer. It will also look things up on the web when the answer depends on something
                current.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {PROMPTS.map((p) => (
                  <button key={p} type="button" className="btn btn-ghost text-left justify-start h-auto py-2.5 whitespace-normal" onClick={() => send(p)} disabled={busy}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {active?.messages.map((m, i) => (
                <div key={i}>
                  {m.role === "user" ? (
                    <div className="text-sm font-semibold text-ink">{m.content}</div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-sm text-dim whitespace-pre-wrap leading-relaxed">{m.content}</div>
                      {m.sources && m.sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="label">From the course</span>
                          {m.sources.map((s) => (
                            <Link key={s.id} href={kbHref.lesson(s.id)} className="pill pill-gold hover:underline">
                              <BookOpen size={11} strokeWidth={2} />
                              {s.title}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {pendingQuestion && (
                <>
                  <div className="text-sm font-semibold text-ink">{pendingQuestion}</div>
                  <div className="flex items-center gap-2 text-sm text-mute">
                    <Loader2 size={14} className="animate-spin" />
                    Reading the course…
                  </div>
                </>
              )}
              <div ref={endRef} />
            </div>
          )}
        </Card>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex gap-2"
        >
          <input
            className="input flex-1"
            placeholder={active ? "Ask a follow-up…" : "Ask Da Vinci anything…"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            aria-label="Ask Da Vinci"
          />
          <button className="btn btn-primary" type="submit" disabled={busy || !input.trim()}>
            Ask
          </button>
        </form>

        <p className="text-xs text-mute">
          Da Vinci teaches the method, not the coaches&apos; own businesses — it won&apos;t name the brands, products, suppliers or people behind the examples in the course. Everything it says is
          general information, not financial advice; check anything that touches your own cash against your forecast before you act on it.
        </p>
      </div>
    </div>
  );
}
