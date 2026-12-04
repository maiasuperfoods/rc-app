"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { answer, redactionConfigured, titleFor } from "@/lib/davinci";
import { resolveAnthropicKey } from "@/lib/integrations/anthropic";
import type { DaVinciThread } from "@/lib/types";

const MAX_QUESTION = 2000;

/**
 * Asks one question and returns the whole thread back. A thread belongs to the person who wrote
 * it, so everything here is scoped to the signed-in user as well as the brand.
 */
export async function askDaVinci(threadId: string | null, question: string): Promise<{ thread: DaVinciThread; error?: string }> {
  const ctx = await getContext({ requireTenant: true });
  const tenantId = ctx.tenant!.id;
  const q = question.trim().slice(0, MAX_QUESTION);

  const threads = await ctx.db.davinciThreads(tenantId, ctx.user.id);
  const existing = threadId ? threads.find((t) => t.id === threadId) : null;
  const thread: DaVinciThread = existing ?? { id: randomUUID(), title: titleFor(q), messages: [], updatedAt: new Date().toISOString() };

  thread.messages = [...thread.messages, { role: "user", content: q, at: new Date().toISOString() }];

  // Without the protected-name list configured, lesson text would go to the model and come back
  // unfiltered. Refusing to answer is the only safe default: the whole point of this tab is that
  // it teaches the method without handing over the program's own businesses.
  if (!redactionConfigured()) {
    thread.messages = [
      ...thread.messages,
      {
        role: "assistant",
        content: "Da Vinci isn't switched on yet. Your coach needs to finish setting it up before it can answer from the course material.",
        at: new Date().toISOString(),
      },
    ];
    return { thread, error: "DAVINCI_REDACT is not set on the server, so the course-material filter is inactive and the tab answers nothing." };
  }

  const key = await resolveAnthropicKey(tenantId);
  const res = await answer({ question: q, history: thread.messages.slice(0, -1), stage: ctx.tenant!.stage, key });
  thread.messages = [
    ...thread.messages,
    res.answer
      ? { role: "assistant" as const, content: res.answer.text, at: new Date().toISOString(), sources: res.answer.sources }
      : { role: "assistant" as const, content: res.error, at: new Date().toISOString() },
  ];
  thread.updatedAt = new Date().toISOString();
  if (!existing) thread.title = titleFor(q);

  await ctx.db.saveDavinciThread(tenantId, ctx.user.id, thread);
  revalidatePath("/da-vinci");
  return { thread };
}

export async function deleteThread(id: string) {
  const ctx = await getContext({ requireTenant: true });
  await ctx.db.deleteDavinciThread(ctx.tenant!.id, ctx.user.id, id);
  revalidatePath("/da-vinci");
}
