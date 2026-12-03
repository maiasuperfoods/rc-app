/**
 * One place that talks to the Anthropic API, so every AI feature in the app shares the same
 * timeout, the same failure behaviour and the same model setting.
 *
 * Every caller is responsible for what it puts in the prompt. Nothing here adds context on its
 * own: a brand's numbers reach the model only because the feature asking the question put them
 * there, and no feature passes another brand's data.
 */

export type Role = "user" | "assistant";
export interface Msg {
  role: Role;
  content: string | unknown[];
}
export interface ToolUse {
  id: string;
  name: string;
  input: Record<string, unknown>;
}
export interface Reply {
  text: string;
  toolUses: ToolUse[];
  /** True when the model stopped to call a tool rather than finishing its answer. */
  stoppedForTool: boolean;
}

export const hasAnthropic = () => Boolean(process.env.ANTHROPIC_API_KEY);
const MODEL = () => process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-5";

/** The hosted web-search tool. Only added when a caller opts in, and dropped on rejection. */
export const webSearchTool = (maxUses = 4) => ({ type: "web_search_20250305", name: "web_search", max_uses: maxUses });

interface Block {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
}

async function post(body: Record<string, unknown>, timeoutMs: number) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return res;
}

/**
 * Sends one request and returns the text and any tool calls. Returns null when the key is
 * missing or the call fails — callers fall back to something deterministic rather than showing
 * an error, because an AI helper going quiet should never block the page it sits on.
 */
export async function ask(args: {
  system: string;
  messages: Msg[];
  tools?: Record<string, unknown>[];
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<Reply | null> {
  if (!hasAnthropic()) return null;
  const base = {
    model: MODEL(),
    max_tokens: args.maxTokens ?? 1200,
    system: args.system,
    messages: args.messages,
  };
  const timeout = args.timeoutMs ?? 45000;
  try {
    let res = await post(args.tools?.length ? { ...base, tools: args.tools } : base, timeout);

    // A workspace without the hosted web-search tool rejects the request outright. Losing the
    // live-web answer is much better than losing the answer, so drop the server tools and ask
    // again with whatever is left.
    if (!res.ok && res.status === 400 && args.tools?.some((t) => typeof t.type === "string")) {
      const local = args.tools.filter((t) => typeof t.type !== "string");
      res = await post(local.length ? { ...base, tools: local } : base, timeout);
    }
    if (!res.ok) return null;

    const json = (await res.json()) as { content?: Block[]; stop_reason?: string };
    const blocks = json.content ?? [];
    return {
      text: blocks.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim(),
      toolUses: blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id ?? "", name: b.name ?? "", input: b.input ?? {} })),
      stoppedForTool: json.stop_reason === "tool_use",
    };
  } catch {
    return null;
  }
}
