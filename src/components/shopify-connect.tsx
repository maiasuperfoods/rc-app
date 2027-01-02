"use client";
import { useState } from "react";

/** Accepts "my-store", "my-store.myshopify.com" or a pasted admin link, and returns the store handle. */
export function shopHandle(raw: string): string | null {
  let v = raw.trim().toLowerCase();
  if (!v) return null;
  v = v.replace(/^https?:\/\//, "");
  const admin = v.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/);
  if (admin) return admin[1];
  v = v.split(/[/?#]/)[0].replace(/\.myshopify\.com$/, "");
  return /^[a-z0-9][a-z0-9-]*$/.test(v) ? v : null;
}

/**
 * Asks for the store address here, in the page, and then hands over to Shopify to approve.
 * `returnTo` is the path on this site to come back to afterwards.
 */
export function ShopifyConnect({ returnTo, label = "Continue to Shopify", compact = false }: { returnTo: string; label?: string; compact?: boolean }) {
  const [value, setValue] = useState("");
  const [touched, setTouched] = useState(false);
  const handle = shopHandle(value);
  const bad = touched && value.trim() !== "" && !handle;
  // A plain GET form: the start route answers with a redirect to Shopify, which needs a full page load.
  const check = (e: React.FormEvent) => {
    setTouched(true);
    if (!handle) e.preventDefault();
  };
  return (
    <form method="get" action="/api/integrations/shopify/start" onSubmit={check} className={compact ? "" : "max-w-md"}>
      <input type="hidden" name="shop" value={handle ? `${handle}.myshopify.com` : ""} />
      <input type="hidden" name="return" value={returnTo} />
      <label className="block">
        <span className="label block mb-1.5">Store address</span>
        <span className={`flex items-stretch rounded-lg border bg-panel overflow-hidden ${bad ? "border-bad" : "border-line-strong focus-within:border-gold"}`}>
          <input
            className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-ink outline-none placeholder:text-mute"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => setTouched(true)}
            placeholder="your-store"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={bad}
          />
          <span className="px-3 grid place-items-center text-sm text-mute bg-hover border-l border-line">.myshopify.com</span>
        </span>
      </label>
      <p className={`text-xs mt-1.5 ${bad ? "text-bad" : "text-mute"}`}>
        {bad ? "That does not look like a Shopify store address. It is the name before .myshopify.com." : "Not your public website. Find it in Shopify admin under Settings, then Domains. Pasting a full link works too."}
      </p>
      <button className="btn btn-primary mt-3" disabled={!handle}>
        {label}
      </button>
    </form>
  );
}
