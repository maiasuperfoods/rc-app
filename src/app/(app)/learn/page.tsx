import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getContext } from "@/lib/data";

export const metadata = { title: "Learn · Renaissance Commerce" };

/** The Learn tab on a phone: the course first, then the tools and libraries around it. */
export default async function LearnPage() {
  const ctx = await getContext();
  const places: { href: string; title: string; sub: string; primary?: boolean }[] = [
    { href: "/knowledge-base", title: "Course", sub: "Pick up where you left off, or find a lesson.", primary: true },
    ...(ctx.tenant || ctx.isCoach ? [{ href: "/da-vinci", title: "Da Vinci", sub: "Ask a question and get an answer from the course and your own numbers." }] : []),
    { href: "/resources", title: "Resources", sub: "The Pre-Sales Vault and Post-Purchase Vault: winning pages and funnels, taken apart." },
    { href: "/resources/partners", title: "Partner program", sub: "Tools we use, with a deal for you." },
  ];
  return (
    <div className="space-y-3 max-w-2xl">
      <header className="mb-1">
        <div className="label text-gold-soft">Learn</div>
        <h1 className="display text-3xl leading-9 mt-1.5">The course and everything around it</h1>
      </header>
      {places.map((p) => (
        <Link key={p.href} href={p.href} className={`card p-4 flex items-center gap-3 active:bg-hover transition ${p.primary ? "border-gold/50" : ""}`}>
          <div className="flex-1 min-w-0">
            <div className="text-ink font-medium">{p.title}</div>
            <div className="text-sm text-mute mt-0.5">{p.sub}</div>
          </div>
          <ChevronRight size={20} strokeWidth={1.75} className="text-mute shrink-0" aria-hidden />
        </Link>
      ))}
    </div>
  );
}
