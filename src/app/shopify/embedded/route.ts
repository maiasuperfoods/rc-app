import { NextResponse, type NextRequest } from "next/server";
import { shopifyCleanShop } from "@/lib/integrations/shopify";

export const dynamic = "force-dynamic";

/**
 * The page Shopify renders inside the admin.
 *
 * Served as hand-written HTML rather than a React page because Shopify's review checks two
 * things about it that a framework page can't guarantee:
 *
 *   - App Bridge is loaded from Shopify's CDN as the FIRST script in <head>, synchronously (no
 *     async, defer or module), with the API key in the `shopify-api-key` meta tag. A framework
 *     script loader injects it wherever and however it likes.
 *   - The page authenticates with an ID token. It asks App Bridge for one and sends it to
 *     /api/shopify/session, which verifies it, exchanges it for an access token when the store
 *     has none (how a store connects: Shopify's managed install never redirects through OAuth),
 *     and returns this store's connection status.
 *
 * The dashboards themselves are a full-screen workspace and open in their own window; this page
 * says whether the store is linked, how far its data has loaded, and opens them.
 */
export async function GET(req: NextRequest) {
  const shop = shopifyCleanShop(req.nextUrl.searchParams.get("shop"));
  const apiKey = process.env.NEXT_PUBLIC_SHOPIFY_CLIENT_ID ?? process.env.SHOPIFY_CLIENT_ID ?? "";
  const appUrl = (process.env.APP_URL ?? "https://app.renaissancecommerce.com").replace(/\/$/, "");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="shopify-api-key" content="${attr(apiKey)}">
<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Renaissance Commerce</title>
<style>
  :root { color-scheme: light; --ink:#1a1a1a; --dim:#5c5f62; --line:#e1e3e5; --gold:#8a6d1f; --good:#0f7a3d; --good-bg:#e3f6ea; --warn:#8a5a00; --warn-bg:#fff4de; --bad:#a3261a; --bad-bg:#fde8e6; }
  * { box-sizing: border-box; }
  body { margin:0; background:#f1f1f1; color:var(--ink); font:14px/1.5 -apple-system, BlinkMacSystemFont, "San Francisco", "Segoe UI", Roboto, "Helvetica Neue", sans-serif; }
  main { max-width:560px; margin:0 auto; padding:24px 16px; }
  .card { background:#fff; border-radius:12px; box-shadow:0 1px 0 rgba(0,0,0,.05), 0 0 0 1px var(--line); padding:24px; }
  .brand { display:flex; align-items:center; gap:10px; margin-bottom:18px; }
  .mark { width:32px; height:32px; border-radius:8px; background:#111; color:#e8dcc0; display:grid; place-items:center; font:600 15px Georgia, serif; }
  .name { font-weight:600; }
  h1 { font-size:18px; margin:0 0 6px; }
  p { margin:0 0 12px; color:var(--dim); }
  .pill { display:inline-block; font-size:12px; font-weight:600; padding:2px 10px; border-radius:999px; margin-bottom:12px; }
  .good { color:var(--good); background:var(--good-bg); } .warn { color:var(--warn); background:var(--warn-bg); } .bad { color:var(--bad); background:var(--bad-bg); }
  dl { display:grid; grid-template-columns:auto 1fr; gap:6px 16px; margin:4px 0 18px; font-size:13px; }
  dt { color:var(--dim); } dd { margin:0; }
  .bar { height:6px; background:var(--line); border-radius:999px; overflow:hidden; margin-top:4px; }
  .bar > span { display:block; height:100%; background:var(--gold); }
  button { appearance:none; border:0; border-radius:8px; background:#1a1a1a; color:#fff; font:600 14px inherit; padding:10px 16px; cursor:pointer; width:100%; }
  button:hover { background:#000; }
  .foot { font-size:12px; color:var(--dim); margin-top:14px; text-align:center; }
  .foot a { color:var(--dim); }
  .skeleton { color:var(--dim); }
</style>
</head>
<body>
<main>
  <div class="card">
    <div class="brand"><div class="mark">RC</div><div class="name">Renaissance Commerce</div></div>
    <div id="view"><p class="skeleton">Checking this store&rsquo;s connection&hellip;</p></div>
  </div>
  <p class="foot">Read-only access &middot; <a href="${attr(appUrl)}/policy" target="_blank" rel="noreferrer">Privacy policy</a></p>
</main>
<script>
(function () {
  var APP = ${JSON.stringify(appUrl)};
  var SHOP = ${JSON.stringify(shop)};
  var view = document.getElementById("view");

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ago(iso) {
    if (!iso) return "not yet";
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + " min ago";
    var h = Math.round(m / 60); if (h < 48) return h + " h ago";
    return Math.round(h / 24) + " days ago";
  }
  // Leaves the admin frame for a full window. App Bridge handles a _top open from inside the admin.
  function go(path) { window.open(APP + path, "_top"); }
  window.rcGo = go;

  function render(d) {
    var store = esc(d.shop || SHOP || "This store");
    if (d.state === "linked") {
      var loaded = d.historyLoaded == null ? null : Math.round(d.historyLoaded * 100);
      view.innerHTML =
        '<span class="pill good">Connected</span>' +
        '<h1>' + store + ' is linked' + (d.brand ? ' to ' + esc(d.brand) : '') + '</h1>' +
        '<p>Your orders, products and inventory sync automatically. Unit economics, the cash forecast, inventory planning and the weekly review open in a full window.</p>' +
        '<dl><dt>Last synced</dt><dd>' + esc(ago(d.lastSyncAt)) + '</dd>' +
        (loaded != null && loaded < 100 ? '<dt>History</dt><dd>' + loaded + '% loaded<div class="bar"><span style="width:' + loaded + '%"></span></div></dd>' : '') +
        '</dl>' +
        '<button onclick="rcGo(\\'/\\')">Open my dashboard</button>';
    } else if (d.state === "reconnect") {
      view.innerHTML =
        '<span class="pill warn">Needs attention</span>' +
        '<h1>' + store + ' needs reconnecting</h1>' +
        '<p>' + esc(d.problem || "The connection to this store stopped working.") + '</p>' +
        '<button onclick="rcGo(\\'/integrations\\')">Open Connections</button>';
    } else if (d.state === "pending") {
      view.innerHTML =
        '<span class="pill good">Installed</span>' +
        '<h1>Sign in to link ' + store + '</h1>' +
        '<p>The app is installed and has read access to this store. Sign in to your Renaissance Commerce account and the store links to it; orders, products and inventory start loading straight away.</p>' +
        '<button onclick="rcGo(\'/shopify/connected?claim=' + encodeURIComponent(d.claim || "") + '\')">Sign in to finish</button>';
    } else {
      view.innerHTML =
        '<span class="pill warn">Not linked</span>' +
        '<h1>' + store + ' isn&rsquo;t linked to an account yet</h1>' +
        '<p>Sign in and connect it from the Connections page.</p>' +
        '<button onclick="rcGo(\\'/integrations\\')">Open Connections</button>';
    }
  }

  function fail(msg) {
    view.innerHTML = '<span class="pill bad">Couldn&rsquo;t load</span><h1>We couldn&rsquo;t check this store</h1><p>' + esc(msg) + '</p><button onclick="location.reload()">Try again</button>';
  }

  // Asks App Bridge for an ID token and sends it explicitly. When the server answers 401 with
  // X-Shopify-Retry-Invalid-Session-Request, the token went stale on the way: get a new one, once.
  async function call(retried) {
    var token = await window.shopify.idToken();
    var r = await fetch("/api/shopify/session", { headers: { Authorization: "Bearer " + token } });
    if (r.status === 401 && !retried && r.headers.get("X-Shopify-Retry-Invalid-Session-Request")) return call(true);
    return r;
  }

  async function load() {
    try {
      if (!window.shopify || !window.shopify.idToken) return fail("Open this page from your Shopify admin.");
      var r = await call(false);
      if (!r.ok) {
        var body = null; try { body = await r.json(); } catch (e) {}
        return fail(r.status === 401 ? "Your session expired. Reload the page." : (body && body.error) || "Something went wrong on our side. Try again in a moment.");
      }
      render(await r.json());
    } catch (e) {
      fail("Something went wrong. Reload the page.");
    }
  }
  load();
})();
</script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      // The proxy sets frame-ancestors on the embedded=1 load; set it here too for direct loads.
      ...(shop ? { "content-security-policy": `frame-ancestors https://${shop} https://admin.shopify.com;` } : {}),
    },
  });
}

function attr(s: string) {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
