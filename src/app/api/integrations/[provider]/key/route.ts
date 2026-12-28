import { NextResponse, after, type NextRequest } from "next/server";
import { firstSync } from "@/lib/jobs/sync";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/server";
import { saveCredentials, type Provider } from "@/lib/integrations/store";
import { tripleWhale } from "@/lib/integrations/triple-whale";
import { lifetimely } from "@/lib/integrations/lifetimely";
import { commslayer } from "@/lib/integrations/commslayer";
import type { Credentials } from "@/lib/integrations/types";

export const maxDuration = 300;

// No "anthropic": AI runs on the program's key (see resolveAnthropicKey). DELETE still removes an old one.
const connectors = { triple_whale: tripleWhale, lifetimely, commslayer } as const;

/** Key-based connections: validate with a cheap read, then store encrypted. The key is never echoed back. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const ctx = await getContext({ requireTenant: true });
  if (ctx.demo) return NextResponse.json({ message: "Connections are disabled on demo data." }, { status: 400 });
  const connector = connectors[provider as keyof typeof connectors];
  if (!connector) return NextResponse.json({ message: "Unknown connection." }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { key?: string; extra?: string };
  if (!body.key) return NextResponse.json({ message: "Paste the API key first." }, { status: 400 });
  const creds: Credentials = { apiKey: body.key.trim(), externalId: body.extra?.trim() || undefined };
  try {
    await connector.test(creds);
  } catch (e) {
    return NextResponse.json({ message: e instanceof Error ? e.message : "That key didn't work." }, { status: 400 });
  }
  await saveCredentials(supabaseAdmin(), ctx.tenant!.id, provider as Provider, creds);
  if (provider !== "anthropic") {
    const tenantId = ctx.tenant!.id;
    after(() => firstSync(tenantId));
  }
  return NextResponse.json({ ok: true });
}

/**
 * Removes a stored key. Only the AI key can be disconnected this way: the data feeds own
 * synced history, and dropping their credentials from a button would silently stop the brand's
 * numbers updating with nothing on screen to explain it.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== "anthropic") return NextResponse.json({ message: "That connection can't be removed here." }, { status: 400 });
  const ctx = await getContext({ requireTenant: true });
  if (ctx.demo) return NextResponse.json({ message: "Connections are disabled on demo data." }, { status: 400 });
  const { error } = await supabaseAdmin().from("integrations").delete().eq("tenant_id", ctx.tenant!.id).eq("provider", "anthropic");
  if (error) return NextResponse.json({ message: "Couldn't remove that key." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
