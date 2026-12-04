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

/**
 * Why a call failed, in a sentence safe to show anyone. A silent failure in an AI feature is
 * miserable to diagnose from the outside — "it isn't working" could be a bad key, an exhausted
 * budget or a dropped connection, and they need completely different fixes — so every caller
 * gets something specific to pass on, and the detail goes to the server log.
 */
export interface AskError {
  status?: number;
  human: string;
}
export type AskResult = { reply: Reply; error?: undefined } | { reply?: undefined; error: AskError };

function humanise(status: number | undefined, body: string, source: "tenant" | "app"): string {
  const mine = source === "tenant";
  if (status === 401 || status === 403)
    return mine
      ? "Anthropic rejected your Claude key. Reconnect it on the Connections page."
      : "The app's Claude key was rejected. Your coach needs to check it — or connect your own key on the Connections page.";
  if (status === 429)
    return mine
      ? "Your Claude account is rate limited or out of credit right now."
      : "The shared Claude account is rate limited or out of credit. Connecting your own key on the Connections page avoids this.";
  if (status === 404) return "The configured AI model doesn't exist. Check ANTHROPIC_MODEL on the server.";
  if (status === 400) return `The request was rejected${body ? `: ${body.slice(0, 140)}` : "."}`;
  if (status && status >= 500) return "The AI service is having trouble. Try again shortly.";
  return "The AI service couldn't be reached. Try again shortly.";
}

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

async function post(body: Record<string, unknown>, timeoutMs: number, apiKey: string) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return res;
}

/**
 * Sends one request and returns the text and any tool calls, or a reason it couldn't.
 *
 * `label` names the feature in the server log, so a failure in Da Vinci is distinguishable from
 * one in the spend copilot without reading stack traces.
 */
export async function ask(args: {
  label: string;
  system: string;
  messages: Msg[];
  tools?: Record<string, unknown>[];
  maxTokens?: number;
  timeoutMs?: number;
  /** The brand's own key when they have connected one, otherwise the app's. */
  apiKey: string;
  keySource?: "tenant" | "app";
}): Promise<AskResult> {
  if (!args.apiKey) return { error: { human: "No Claude key is available. Connect one on the Connections page." } };
  const source = args.keySource ?? "app";
  const base = {
    model: MODEL(),
    max_tokens: args.maxTokens ?? 1200,
    system: args.system,
    messages: args.messages,
  };
  const timeout = args.timeoutMs ?? 45000;

  // Server tools (web search) are a workspace setting, and a workspace without them rejects the
  // whole request. Which status that rejection carries is not worth betting on, so ANY failure
  // with server tools attached is retried without them: losing the live-web answer beats losing
  // the answer. Local tool definitions stay, since those are ours and always valid.
  const serverTools = args.tools?.filter((t) => typeof t.type === "string") ?? [];
  const localTools = args.tools?.filter((t) => typeof t.type !== "string") ?? [];

  try {
    let res = await post(args.tools?.length ? { ...base, tools: args.tools } : base, timeout, args.apiKey);
    let body = res.ok ? "" : await res.text().catch(() => "");

    if (!res.ok && serverTools.length) {
      console.error(`[ai:${args.label}] ${res.status} with server tools, retrying without: ${body.slice(0, 300)}`);
      res = await post(localTools.length ? { ...base, tools: localTools } : base, timeout, args.apiKey);
      body = res.ok ? "" : await res.text().catch(() => "");
    }

    if (!res.ok) {
      console.error(`[ai:${args.label}] ${res.status} (${source} key) ${body.slice(0, 500)}`);
      let detail = "";
      try {
        detail = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? "";
      } catch {
        detail = "";
      }
      return { error: { status: res.status, human: humanise(res.status, detail, source) } };
    }

    const json = (await res.json()) as { content?: Block[]; stop_reason?: string };
    const blocks = json.content ?? [];
    return {
      reply: {
        text: blocks.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim(),
        toolUses: blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id ?? "", name: b.name ?? "", input: b.input ?? {} })),
        stoppedForTool: json.stop_reason === "tool_use",
      },
    };
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    console.error(`[ai:${args.label}] ${timedOut ? "timed out" : "threw"}: ${String(e)}`);
    return { error: { human: timedOut ? "The model took too long to answer. Try a shorter question." : "The AI service couldn't be reached. Try again shortly." } };
  }
}
