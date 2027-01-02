export const briefDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", day: "numeric", month: "short" });

/**
 * The week in one line and two sentences, from three facts: did revenue grow, did new customers
 * cost more than the limit, and was anything left after ads. Fixed wording per case, so the
 * headline can always be traced to the figures under it.
 */
export function briefHeadline(m: { revenue: number; newCustomers: number; ncpa: number; contributionMargin: number }, p: { revenue: number }, limit: number | null): { headline: string; body: string } {
  const k = (n: number) => (Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(Math.abs(n) >= 100000 ? 0 : 1)}K` : `$${Math.round(n)}`);
  const d = p.revenue > 0 ? (m.revenue - p.revenue) / p.revenue : null;
  const up = d == null ? null : d >= 0;
  const over = limit != null && m.newCustomers > 0 ? m.ncpa > limit : null;
  const size = up == null ? "This week" : Math.abs(d!) < 0.03 ? "A flat week" : up ? "A bigger week" : "A smaller week";
  const headline =
    m.contributionMargin < 0 ? `${size}, and it lost money after ads.`
    : over === true ? (up ? `${size}, bought at too high a price.` : `${size}, and customers cost too much.`)
    : over === false ? (up ? `${size}, at a price you can afford.` : `${size}, but each customer still paid for itself.`)
    : `${size}. Set your limit to judge what customers cost.`;
  const rev = d == null ? `Revenue was ${k(m.revenue)}` : `Revenue ${up ? "rose" : "fell"} ${Math.abs(d * 100).toFixed(0)}% to ${k(m.revenue)}`;
  const cust = m.newCustomers > 0 ? ` and you added ${Math.round(m.newCustomers).toLocaleString()} new customers.` : ".";
  const cost = m.newCustomers > 0 ? (limit == null ? ` Each one cost $${Math.round(m.ncpa)}.` : over ? ` Each one cost $${Math.round(m.ncpa)}, which is $${Math.round(m.ncpa - limit)} more than your margins allow.` : ` Each one cost $${Math.round(m.ncpa)}, inside your $${Math.round(limit)} limit.`) : "";
  const left = ` ${m.contributionMargin >= 0 ? `${k(m.contributionMargin)} was left after ads.` : `You were ${k(Math.abs(m.contributionMargin))} short after ads.`}`;
  return { headline, body: rev + cust + cost + left };
}
