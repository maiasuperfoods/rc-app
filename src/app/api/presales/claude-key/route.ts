// The Pre-Sales Builder asks for a brand's own Claude key the first time that brand signs in, so a
// student who already connected Claude here does not paste it twice. Server to server only: the
// caller must present PRESALES_SSO_SECRET. Only the brand's own key is ever returned, never the app's.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { loadCredentials } from "@/lib/integrations/store";

export const dynamic = "force-dynamic";

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: Request) {
  const secret = process.env.PRESALES_SSO_SECRET || "";
  const given = req.headers.get("x-presales-secret") || "";
  if (!secret || !sameSecret(given, secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { tenant_id } = (await req.json().catch(() => ({}))) as { tenant_id?: string };
  if (!tenant_id) return NextResponse.json({ error: "tenant_id required" }, { status: 400 });
  try {
    const creds = await loadCredentials(supabaseAdmin(), tenant_id, "anthropic");
    return NextResponse.json({ key: creds?.apiKey?.trim() || null });
  } catch {
    return NextResponse.json({ key: null });
  }
}
