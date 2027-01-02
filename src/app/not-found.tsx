import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";

export const metadata = { title: "Page not found · Renaissance Commerce" };

const PLACES: [string, string, string][] = [
  ["/", "Today", "What needs you now"],
  ["/wbr", "Weekly brief", "Used to be called the WBR"],
  ["/unit-economics", "Profit per order", "Used to be called Unit Economics"],
  ["/knowledge-base", "Course", "Used to be called the Knowledge Base"],
  ["/integrations", "Settings and connections", "Under your name, top right"],
  ["/account", "My account", "Under your name, top right"],
];

export default function NotFound() {
  return (
    <AuthFrame>
      <div className="label text-gold-soft">Nothing at this address</div>
      <h1 className="display text-2xl leading-8 mt-2">That page does not exist, or has moved</h1>
      <p className="text-sm text-dim mt-2">The link may be out of date. These are the places people usually mean to go.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {PLACES.map(([href, name, note]) => (
          <li key={href}>
            <Link href={href} className="flex items-baseline justify-between gap-3 py-2.5 group">
              <span className="text-sm text-ink group-hover:text-gold-soft">{name}</span>
              <span className="text-xs text-mute text-right">{note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </AuthFrame>
  );
}
