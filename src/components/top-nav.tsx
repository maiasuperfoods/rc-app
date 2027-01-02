"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChevronLeft, BarChart3, BookOpen, Home, Map, MessagesSquare, Palette, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { locate, type NavSection } from "@/lib/nav";
import type { KbNavTree as KbNavTreeData } from "@/lib/kb";
import { KbNavTree } from "./kb/nav-tree";

/** The section tabs in the top bar. Hidden on phones, where the bottom bar takes over. */
export function SectionTabs({ sections }: { sections: NavSection[] }) {
  const path = usePathname();
  const { section } = locate(sections, path);
  return (
    <nav aria-label="Main" className="hidden md:flex items-stretch gap-1 self-stretch min-w-0">
      {sections.map((s) => (
        <Link key={s.id} href={s.href} aria-current={section?.id === s.id ? "page" : undefined} className={`topnav-tab ${section?.id === s.id ? "active" : ""}`}>
          {s.label}
        </Link>
      ))}
    </nav>
  );
}

/** Second row: the pages inside the current section. Scrolls sideways on a phone. */
export function SectionPages({ sections, pendingReferrals = 0 }: { sections: NavSection[]; pendingReferrals?: number }) {
  const path = usePathname();
  const { section, item } = locate(sections, path);
  if (!section?.items) return null;
  // On a phone a section with a hub page shows one back link instead of a row of pills: the hub
  // lists the section's pages, so the pills would only repeat it.
  const onHub = section.hub != null && path === section.hub;
  return (
    <nav aria-label={section.label} className={`border-b border-line bg-elev ${onHub ? "hidden md:block" : ""}`}>
      {section.hub && !onHub && (
        <div className="md:hidden px-2 py-1">
          <Link href={section.hub} className="inline-flex items-center gap-0.5 min-h-10 px-2 text-sm text-gold-soft">
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden />
            {section.label}
          </Link>
        </div>
      )}
      <div className={`mx-auto max-w-[1400px] px-4 md:px-10 py-2 gap-1.5 overflow-x-auto ${section.hub ? "hidden md:flex" : "flex"}`}>
        {section.items.map((i) =>
          i.external ? (
            <a key={i.href} href={i.href} target="_blank" rel="noopener" className="subnav-pill">
              {i.label}
              <ArrowUpRight size={13} strokeWidth={1.75} className="opacity-60" />
            </a>
          ) : (
            <Link key={i.href} href={i.href} aria-current={item?.href === i.href ? "page" : undefined} className={`subnav-pill ${item?.href === i.href ? "active" : ""}`}>
              {i.label}
              {i.badge === "referrals" && pendingReferrals > 0 && <span className="pill pill-gold tabular-nums">{pendingReferrals}</span>}
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}

const TAB_ICON: Record<string, LucideIcon> = { coach: Users, today: Home, roadmap: Map, numbers: BarChart3, brand: Palette, creative: Palette, coaching: MessagesSquare, learn: BookOpen };
function Icon({ id }: { id: string }) {
  const I = TAB_ICON[id];
  return I ? <I size={20} strokeWidth={1.75} aria-hidden /> : null;
}

/** Phone only: five thumb-reach tabs fixed to the bottom of the screen. */
export function BottomTabs({ sections }: { sections: NavSection[] }) {
  const path = usePathname();
  const { section } = locate(sections, path);
  const isCoach = sections.some((s) => s.id === "coach");
  const tabs = sections.filter((s) => s.id !== "roadmap" && !(isCoach && s.id === "coaching")).slice(0, 5);
  return (
    <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-30 flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
      {tabs.map((s) => (
        <Link key={s.id} href={s.hub ?? s.href} aria-current={section?.id === s.id ? "page" : undefined} className={`bottom-tab ${section?.id === s.id ? "active" : ""}`}>
          <Icon id={s.id} />
          <span>{s.short ?? s.label}</span>
        </Link>
      ))}
    </nav>
  );
}

/** The course outline sits beside the page only while you are inside the course. */
export function CourseRail({ kb, always = false, children }: { kb?: KbNavTreeData; always?: boolean; children?: ReactNode }) {
  const path = usePathname();
  if (!kb || kb.length === 0 || !(always || path.startsWith("/knowledge-base"))) return null;
  return (
    <aside className="hidden lg:block w-[264px] shrink-0 border-r border-line bg-elev">
      <div className="sticky top-0 max-h-screen overflow-y-auto px-3 py-4">
        <div className="label px-3 pb-1">Course outline</div>
        <KbNavTree tree={kb} alwaysOpen={always} />
        {children}
      </div>
    </aside>
  );
}
