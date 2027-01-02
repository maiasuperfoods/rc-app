"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";

/** Changes the name shown across the app. Coaches' names come from Renaissance OS and are not edited here. */
export async function saveName(_: unknown, form: FormData): Promise<{ ok?: boolean; error?: string }> {
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return { error: "Enter your name, between 2 and 80 characters." };
  const ctx = await getContext();
  if (ctx.demo) return { error: "Nothing is saved in the demo." };
  if (ctx.isCoach) return { error: "Your name is managed in Renaissance OS." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ data: { full_name: name } });
  if (error) return { error: "That did not save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Ends every other session on this account and keeps this one. */
export async function signOutElsewhere(): Promise<{ ok?: boolean; error?: string }> {
  const ctx = await getContext();
  if (ctx.demo) return { error: "There is nothing to sign out of in the demo." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.signOut({ scope: "others" });
  return error ? { error: "That did not work. Try again." } : { ok: true };
}
