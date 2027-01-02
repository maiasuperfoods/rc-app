/**
 * The app's sections, in the order the top bar shows them. Routes are unchanged from the sidebar
 * version: this only groups and renames them, so every existing link and bookmark still works.
 */
export interface NavItem { href: string; label: string; external?: boolean; badge?: "referrals" }
/** `hub` is the section's landing page on a phone: the bottom tab opens it, and its pages link back to it. */
export interface NavSection { id: string; label: string; short?: string; href: string; hub?: string; items?: NavItem[]; exact?: boolean }

const COACH: NavSection = {
  id: "coach",
  label: "Coach",
  href: "/admin",
  items: [
    { href: "/admin", label: "Students" },
    { href: "/admin/success", label: "Student success" },
    { href: "/admin/calls", label: "Calls" },
    { href: "/admin/access", label: "Invites and access" },
    { href: "/admin/referrals", label: "Referrals", badge: "referrals" },
  ],
};
const REFERRALS: NavSection = { id: "coach", label: "Referrals", href: "/admin/referrals" };
const LEARN: NavSection = {
  id: "learn",
  label: "Learn",
  href: "/knowledge-base",
  hub: "/learn",
  items: [
    { href: "/knowledge-base", label: "Course" },
    { href: "/da-vinci", label: "Da Vinci" },
    { href: "/resources", label: "Resources" },
    { href: "/resources/partners", label: "Partner program" },
  ],
};
const BRAND: NavSection[] = [
  { id: "today", label: "Today", href: "/", exact: true },
  { id: "roadmap", label: "Roadmap", href: "/roadmap" },
  {
    id: "numbers",
    label: "Numbers",
    href: "/wbr",
    hub: "/numbers",
    items: [
      { href: "/wbr", label: "Weekly brief" },
      { href: "/unit-economics", label: "Profit per order" },
      { href: "/forecast", label: "Forecast and cash" },
      { href: "/spend", label: "Daily spend" },
      { href: "/inventory", label: "Stock" },
    ],
  },
  {
    id: "brand",
    label: "Brand and creative",
    short: "Creative",
    href: "/creative",
    items: [
      { href: "/creative", label: "Creative board" },
      { href: "/brand-book", label: "Brand Book" },
      { href: "/api/presales/launch", label: "Pre-Sales Builder", external: true },
    ],
  },
  { id: "coaching", label: "Coaching", href: "/coaching" },
];

export function sectionsFor(role: { isCoach: boolean; isVa: boolean; hasTenant: boolean }): NavSection[] {
  const out: NavSection[] = [];
  if (role.isCoach) out.push(COACH);
  else if (role.isVa) out.push(REFERRALS);
  if (role.hasTenant) out.push(...BRAND);
  out.push(role.hasTenant || role.isCoach ? LEARN : { ...LEARN, items: LEARN.items!.filter((i) => i.href !== "/da-vinci") });
  return out;
}

const under = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** The section and item a path belongs to: the longest matching href wins, so /resources/partners beats /resources. */
export function locate(sections: NavSection[], path: string): { section: NavSection | null; item: NavItem | null } {
  let best: { section: NavSection; item: NavItem | null; len: number } | null = null;
  for (const section of sections) {
    const candidates: (NavItem | null)[] = section.items?.filter((i) => !i.external) ?? [null];
    if (section.hub && under(path, section.hub) && (!best || section.hub.length > best.len)) best = { section, item: null, len: section.hub.length };
    for (const item of candidates) {
      const href = item?.href ?? section.href;
      if (!under(path, href)) continue;
      if (!best || href.length > best.len) best = { section, item, len: href.length };
    }
  }
  return best ? { section: best.section, item: best.item } : { section: null, item: null };
}
