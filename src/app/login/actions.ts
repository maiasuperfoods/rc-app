"use server";

import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { adminApi } from "@/lib/admin-api";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/server";
import { authUserByEmail, throttled } from "@/lib/supabase/users";
import { appOrigin } from "@/lib/app-origin";
import { sendSignInLink } from "@/lib/pc/email";

/**
 * One form, two kinds of account:
 *  - students: Supabase Auth in the student project (created by a coach's invite)
 *  - coaches/admins: os_members in the admin project. Verified through the admin function, which then
 *    opens a session here with a one-time token (no password is ever stored in the student project).
 */
export async function signInWithPassword(_: unknown, form: FormData): Promise<{ error?: string }> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  // Only ever a path on this site, so a crafted ?next= can't bounce anyone off to another host.
  const raw = String(form.get("next") ?? "");
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : null;
  const sb = await supabaseServer();

  const student = await sb.auth.signInWithPassword({ email, password });
  if (!student.error) redirect(next ?? "/");

  let coach: { token_hash: string; type: string; must_change: boolean } | null = null;
  let coachError: string | null = null;
  try {
    coach = await adminApi({ action: "os-login", email, password }, { anonymous: true });
  } catch (e) {
    coachError = e instanceof Error ? e.message : "Sign-in failed.";
  }
  if (!coach) {
    const wrong = /don't match|Invalid|Enter your email/i.test(coachError ?? "") || /invalid/i.test(student.error.message);
    return { error: wrong ? "That email and password don't match." : coachError ?? student.error.message };
  }
  const { error } = await sb.auth.verifyOtp({ token_hash: coach.token_hash, type: coach.type as EmailOtpType });
  if (error) return { error: "Could not open your session. Try again." };
  redirect(coach.must_change ? "/auth/set-password?first=1" : "/admin");
}

export async function setPassword(_: unknown, form: FormData): Promise<{ error?: string }> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (password.length < 10) return { error: "Use at least 10 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { error: "This link has expired. Ask your coach for a new one." };
  const ctx = await getContext();
  if (ctx.isCoach) {
    // Coach passwords live in the admin project; the shadow user here keeps its random password.
    try {
      await adminApi({ action: "coach-password", password });
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Could not save the password." };
    }
  } else {
    const { error } = await sb.auth.updateUser({ password });
    if (error) return { error: error.message };
  }
  redirect("/");
}

/**
 * Emails a link that signs a student in without a password. The answer is the same whether or not
 * the address has an account, so the form cannot be used to find out who is a customer.
 *
 * Students and referral assistants only. A coach's account here is a shadow of their Renaissance
 * OS login; signing it in by email would skip the check that they are still a coach there, so
 * coaches keep using their password.
 */
export async function emailSignInLink(_: unknown, form: FormData): Promise<{ sent?: string; error?: string }> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter the email you sign in with." };
  const raw = String(form.get("next") ?? "");
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  try {
    const user = await authUserByEmail(email);
    if (user) {
      const admin = supabaseAdmin();
      const { data: roles } = await admin.from("app_roles").select("role").eq("user_id", user.id).limit(1);
      const isCoach = (roles ?? []).length > 0;
      // One email a minute per account, so the form cannot be used to flood someone's inbox.
      if (!isCoach && !(await throttled(user, "signin_link_at", 60))) {
        const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
        if (error) throw new Error(error.message);
        const url = new URL("/auth/confirm", appOrigin());
        url.searchParams.set("token_hash", data.properties.hashed_token);
        url.searchParams.set("type", data.properties.verification_type ?? "magiclink");
        url.searchParams.set("next", next);
        await sendSignInLink({ email, url: url.toString() });
      }
    }
  } catch (e) {
    console.error("[login] sign-in link failed:", e);
    return { error: "We could not send the link just now. Try again in a minute, or use your password." };
  }
  return { sent: email };
}
