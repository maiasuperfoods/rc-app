/**
 * The address links in emails should point at. Production sets APP_URL. A Vercel preview has no
 * APP_URL, so it uses its own branch address (set by Vercel, not by the request), which keeps a
 * link sent from a preview on that preview. Never built from the request's Host header: a forged
 * Host would put a sign-in token on someone else's domain.
 */
export function appOrigin(): string {
  const explicit = process.env.APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "preview") {
    const host = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
    if (host) return `https://${host}`;
  }
  return "https://app.renaissancecommerce.com";
}
