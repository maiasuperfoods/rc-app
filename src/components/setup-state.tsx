import Link from "next/link";
import type { ReactNode } from "react";

export interface SetupOption {
  title: string;
  body: string;
  href: string;
  label: string;
}

/**
 * What a page shows before it has anything of the brand's own to show: what the page is for,
 * up to three ways to fill it (the first is the recommended one), and what will appear here.
 * It never shows sample figures, so nobody mistakes an example for their own numbers.
 */
export function SetupState({ eyebrow, title, body, options, preview, note }: { eyebrow: string; title: string; body: string; options: SetupOption[]; preview: string[]; note?: ReactNode }) {
  return (
    <div className="space-y-5">
      <header className="max-w-3xl">
        <div className="label text-gold-soft">{eyebrow}</div>
        <h1 className="display text-3xl leading-9 md:text-4xl md:leading-[2.75rem] mt-2">{title}</h1>
        <p className="text-dim text-sm mt-2">{body}</p>
      </header>

      {options.length > 0 && (
        <section aria-label="Fill this page">
          <div className="label mb-2">Fill this page</div>
          <div className="grid gap-3 md:grid-cols-3">
            {options.map((o, i) => (
              <div key={o.title} className={`card p-5 flex flex-col ${i === 0 ? "border-gold/50" : ""}`}>
                <div className="text-ink font-medium">{o.title}</div>
                <p className="text-sm text-mute mt-1 flex-1">{o.body}</p>
                <Link href={o.href} className={`btn ${i === 0 ? "btn-primary" : "btn-ghost"} mt-4 self-start`}>
                  {o.label}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card-elev p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div className="text-sm font-semibold text-ink">What you will see here</div>
          <div className="text-xs text-mute">No figures yet</div>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {preview.map((p) => (
            <li key={p} className="flex items-center gap-2.5 rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-sm text-dim">
              <span className="h-1.5 w-1.5 rounded-full bg-gold shrink-0" aria-hidden />
              {p}
            </li>
          ))}
        </ul>
      </section>
      {note && <p className="text-xs text-mute">{note}</p>}
    </div>
  );
}
