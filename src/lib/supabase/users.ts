import type { User } from "@supabase/supabase-js";
import { supabaseAdmin } from "./server";

/** Finds an account by email. Supabase has no lookup by email, so this pages through the list. */
export async function authUserByEmail(email: string): Promise<User | null> {
  const sb = supabaseAdmin();
  const want = email.trim().toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const u = data.users.find((x) => x.email?.toLowerCase() === want);
    if (u) return u;
    if (data.users.length < 200) return null;
  }
  return null;
}

/**
 * True when `key` was stamped on the account less than `seconds` ago; otherwise stamps it now.
 * Kept in app_metadata, which only the service role can write, so it cannot be reset from a browser.
 */
export async function throttled(user: User, key: string, seconds: number): Promise<boolean> {
  const last = Number((user.app_metadata as Record<string, unknown> | undefined)?.[key] ?? 0);
  if (last && Date.now() - last < seconds * 1000) return true;
  await supabaseAdmin().auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, [key]: Date.now() } });
  return false;
}
