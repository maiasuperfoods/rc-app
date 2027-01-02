import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/supabase/server";
import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "./form";
import { setDemoRole } from "@/app/actions";

export const dynamic = "force-dynamic";

/** Only ever a path on this site — never an absolute or protocol-relative URL someone passed in. */
const safeNext = (n: string | undefined) => (n && n.startsWith("/") && !n.startsWith("//") ? n : null);

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string; expired?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const demo = isDemoMode();
  if (demo && !sp.error && !sp.expired) {
    // In demo mode there is nothing to sign into; offer the two demo roles.
    return (
      <AuthFrame>
        <h1 className="display text-3xl leading-9 mb-2">Demo workspace</h1>
        <p className="text-sm text-dim mb-6">No store connected. Pick a seat to look around with invented data.</p>
        <form action={setDemoRole.bind(null, "coach")}><button className="btn btn-primary w-full justify-center mb-2">Enter as coach (all students)</button></form>
        <form action={setDemoRole.bind(null, "student")}><button className="btn btn-secondary w-full justify-center">Enter as a student</button></form>
      </AuthFrame>
    );
  }
  if (!demo) {
    const { supabaseServer } = await import("@/lib/supabase/server");
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    if (data.user) redirect(next ?? "/");
  }
  return (
    <AuthFrame>
      <h1 className="display text-3xl leading-9 mb-2">{sp.expired ? "That link has expired" : "Welcome back"}</h1>
      <p className="text-sm text-dim mb-6">{sp.expired ? "Links work once and for a limited time. Enter your email and we will send a fresh one that signs you straight in." : "Enter your email and we will send a link that signs you in. No password to remember."}</p>
      {sp.error && <div className="rounded-md bg-bad-dim text-bad text-sm px-3 py-2 mb-4">{sp.error}</div>}
      <LoginForm next={next} expired={Boolean(sp.expired)} />
    </AuthFrame>
  );
}
