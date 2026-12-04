/**
 * A brand's own Claude API key.
 *
 * Unlike every other connection here, this one pulls nothing. It is a credential the student
 * supplies so that the AI features in the app — Da Vinci and the spend copilot — run on their
 * account rather than the program's. Two reasons that matters: the cost of a student's questions
 * lands on the student, and one brand asking a lot of questions can no longer rate-limit
 * everyone else.
 *
 * When a brand has no key of its own, the features fall back to the app's key if one is set.
 */

import { supabaseAdmin } from "@/lib/supabase/server";
import { loadCredentials } from "./store";
import type { Credentials } from "./types";

const API = "https://api.anthropic.com/v1/messages";

/** Where a key came from, so a rejection can be blamed on the right person. */
export type KeySource = "tenant" | "app";
export interface ResolvedKey {
  key: string;
  source: KeySource;
}

export const anthropicConnector = {
  /**
   * Validates a key with the smallest possible real request. Anthropic has no "whoami", so this
   * costs one token — cheaper than letting a student discover the key is wrong by losing an
   * answer later.
   */
  async test(creds: Credentials): Promise<void> {
    const key = creds.apiKey?.trim();
    if (!key) throw new Error("Paste your Claude API key first.");
    if (!key.startsWith("sk-ant-")) throw new Error("That doesn't look like a Claude API key — they start with “sk-ant-”. You can create one at console.anthropic.com under API keys.");

    let res: Response;
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5", max_tokens: 1, messages: [{ role: "user", content: "hi" }] }),
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new Error("We couldn't reach Anthropic to check that key. Try again in a moment.");
    }
    if (res.ok) return;

    const body = await res.text().catch(() => "");
    let detail = "";
    try {
      detail = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? "";
    } catch {
      detail = "";
    }
    console.error(`[anthropic:test] ${res.status} ${body.slice(0, 300)}`);
    if (res.status === 401 || res.status === 403) throw new Error("Anthropic rejected that key. Check you copied all of it, and that it hasn't been revoked.");
    if (res.status === 429) throw new Error("That key is valid but rate limited right now. It will work once the limit resets.");
    if (res.status === 400 && /credit|balance|billing/i.test(detail)) throw new Error("That key works, but the account has no credit. Add billing at console.anthropic.com, then connect again.");
    if (res.status === 404) throw new Error("That key works, but this app is set to a model the key can't reach. Tell your coach.");
    throw new Error(detail ? `Anthropic said: ${detail.slice(0, 160)}` : "That key didn't work. Check it and try again.");
  },
};

/**
 * The key this brand's AI features should run on: their own if they have connected one,
 * otherwise the app's. Returns null when neither exists, which the pages turn into an honest
 * "not switched on" rather than a failed request.
 */
export async function resolveAnthropicKey(tenantId: string): Promise<ResolvedKey | null> {
  try {
    const creds = await loadCredentials(supabaseAdmin(), tenantId, "anthropic");
    if (creds?.apiKey) return { key: creds.apiKey, source: "tenant" };
  } catch (e) {
    // A brand's own key failing to load should degrade to the app's key, not break the feature.
    console.error("[anthropic:resolve]", e instanceof Error ? e.message : String(e));
  }
  const app = process.env.ANTHROPIC_API_KEY;
  return app ? { key: app, source: "app" } : null;
}
