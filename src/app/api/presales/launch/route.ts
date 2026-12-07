// One-click sign-in to the Pre-Sales Builder (a separate app). The builder trusts a short-lived,
// single-use ticket signed with PRESALES_SSO_SECRET: who the person is, which brand they are in,
// and whether they are a coach. The ticket travels in the URL fragment, so it never reaches a
// server log; the builder checks the signature, the expiry and that it was not used before.
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getContext } from "@/lib/data";

export const dynamic = "force-dynamic";

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function GET() {
  const secret = process.env.PRESALES_SSO_SECRET;
  const base = (process.env.PRESALES_URL || "").replace(/\/$/, "");
  const app = process.env.APP_URL || "";
  if (!secret || !base) return NextResponse.redirect(new URL("/?presales=unavailable", app || "http://localhost:3000"));

  const ctx = await getContext();
  if (!ctx.isCoach && !ctx.tenant) return NextResponse.redirect(new URL("/onboarding", app || "http://localhost:3000"));

  const payload = {
    v: 1,
    email: ctx.user.email,
    name: ctx.user.name,
    coach: ctx.isCoach,
    // A student's own brand; for a coach, the brand they have open (the builder shows it read only).
    tenant_id: ctx.isCoach ? undefined : ctx.tenant!.id,
    tenant_name: ctx.isCoach ? undefined : ctx.tenant!.name,
    view_tenant_id: ctx.isCoach ? ctx.tenant?.id : undefined,
    exp: Math.floor(Date.now() / 1000) + 120,
    nonce: randomUUID(),
  };
  const body = b64url(Buffer.from(JSON.stringify(payload)));
  const sig = b64url(createHmac("sha256", secret).update(body).digest());
  return NextResponse.redirect(`${base}/sso#t=${body}.${sig}`);
}
