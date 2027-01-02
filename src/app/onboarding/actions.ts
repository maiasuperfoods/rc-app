"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/server";
import { throttled } from "@/lib/supabase/users";
import { sendNotLinkedNotice } from "@/lib/pc/email";
import { SETUP_LATER_COOKIE } from "./later";

export async function finishLater() {
  (await cookies()).set(SETUP_LATER_COOKIE, "1", { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 });
  redirect("/");
}

/**
 * From the "not linked to a brand" page: emails the coaching inbox that this person is waiting.
 * At most once a day per account; pressing it again inside that day says it was already sent.
 */
export async function tellCoach(): Promise<{ sent?: boolean; already?: boolean; error?: string }> {
  const ctx = await getContext();
  if (ctx.demo) return { error: "Nothing is sent from the demo." };
  if (ctx.tenant) return { error: "Your email is linked to a brand now. Reload this page." };
  try {
    const { data, error } = await supabaseAdmin().auth.admin.getUserById(ctx.user.id);
    if (error || !data.user) throw new Error(error?.message ?? "No account");
    if (await throttled(data.user, "coach_told_at", 60 * 60 * 24)) return { already: true };
    await sendNotLinkedNotice({ email: ctx.user.email, name: ctx.user.name && ctx.user.name !== ctx.user.email ? ctx.user.name : null });
    return { sent: true };
  } catch (e) {
    console.error("[onboarding] tell-coach failed:", e);
    return { error: "We could not send that just now. Email your coach directly with the address above." };
  }
}
