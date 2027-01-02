import { pc, pcConfigured } from "./client";
import { num } from "./types";

/** What setup can take from the coaching record instead of asking again. */
export interface SetupPrefill {
  /** Answers the student already gave in their intake form. */
  intake: { revenue30d: number | null; adSpend30d: number | null; storeUrl: string | null; answeredOn: string | null } | null;
  /** The student's own booking page for coaching calls. */
  bookingUrl: string | null;
  coach: string | null;
  /** Start time of the next call already on the calendar, if there is one. */
  nextCall: string | null;
}

/**
 * Reads the intake answers, booking link and next call for a brand that came from the coaching
 * program. Never throws: setup works without any of it, so a coaching-side outage must not block it.
 */
export async function setupPrefill(pcStudentId: string | null): Promise<SetupPrefill | null> {
  if (!pcStudentId || !pcConfigured()) return null;
  try {
    const sb = pc();
    const [{ data: s }, { data: intake }, { data: calls }] = await Promise.all([
      sb.from("pc_students").select("email,first_name,last_name,booking_url,lead_founder").eq("id", pcStudentId).maybeSingle(),
      sb.from("pc_intake").select("answers,updated_at").eq("student_id", pcStudentId).maybeSingle(),
      sb.from("pc_calls").select("scheduled_at").eq("student_id", pcStudentId).eq("status", "scheduled").gt("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(1),
    ]);
    if (!s) return null;
    const a = (intake?.answers ?? {}) as Record<string, unknown>;
    const revenue30d = num(a.revenue_30d);
    const adSpend30d = num(a.ad_spend_30d);
    const storeUrl = String(a.store_url ?? "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase() || null;
    const hasIntake = revenue30d != null || adSpend30d != null || storeUrl != null;
    const base = process.env.CAL_BOOKING_URL;
    const bookingUrl = s.booking_url || (base ? `${base}?email=${encodeURIComponent(s.email)}&name=${encodeURIComponent(`${s.first_name ?? ""} ${s.last_name ?? ""}`.trim())}` : null);
    return {
      intake: hasIntake ? { revenue30d, adSpend30d, storeUrl, answeredOn: intake?.updated_at ?? null } : null,
      bookingUrl,
      coach: s.lead_founder || null,
      nextCall: calls?.[0]?.scheduled_at ?? null,
    };
  } catch (e) {
    console.error("[setup] coaching record unavailable:", e);
    return null;
  }
}
