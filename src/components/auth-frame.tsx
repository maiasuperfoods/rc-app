import { Logo } from "@/components/logo";
import { getTheme } from "@/lib/theme";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Centered card used by sign-in, the invite landing page and set-password. With `aside`, the card
 * sits beside a second panel that says what happens next; on a phone the panel drops underneath.
 */
export async function AuthFrame({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  const theme = await getTheme();
  return (
    <div className="min-h-screen grid place-items-center px-5 py-10 relative">
      <div className="absolute top-4 right-4"><ThemeToggle initial={theme} compact /></div>
      <div className={`w-full ${aside ? "max-w-3xl" : "max-w-sm"}`}>
        <div className="flex items-center gap-3 mb-8 justify-center">
          <Logo className="h-9 w-9" />
          <div className="wordmark text-cream text-lg">Ren<span className="text-gold italic">ai</span>ssance <span className="text-dim text-xs tracking-[0.2em] uppercase">Commerce</span></div>
        </div>
        {aside ? (
          <div className="grid gap-4 md:grid-cols-[1fr_17rem] items-start">
            <div className="card p-6 md:p-7">{children}</div>
            <aside className="card-elev p-5">{aside}</aside>
          </div>
        ) : (
          <div className="card p-6">{children}</div>
        )}
        {/* Every page a merchant reaches before signing in — including the one Shopify sends them to
            after install — links the privacy policy, so it is never more than one click away. */}
        <p className="text-center text-xs text-mute mt-6">
          app.renaissancecommerce.com ·{" "}
          <a href="/policy" className="hover:text-gold-soft hover:underline">
            Privacy policy
          </a>
        </p>
      </div>
    </div>
  );
}
