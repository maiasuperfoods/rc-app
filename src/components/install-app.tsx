"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

// Chrome's install event; not in the DOM typings.
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
type Mode = "checking" | "installed" | "prompt" | "ios" | "manual";
const DISMISS_KEY = "rc_install_hint_dismissed";

let saved: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  // Caught once for the whole app: the browser fires it early and only once per page load.
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); saved = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { saved = null; listeners.forEach((f) => f()); });
}

function detect(): Mode {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if (saved) return "prompt";
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "manual";
}

function useInstall() {
  const [mode, setMode] = useState<Mode>("checking");
  useEffect(() => {
    const update = () => setMode(detect());
    update();
    listeners.add(update);
    return () => { listeners.delete(update); };
  }, []);
  const install = async () => {
    if (!saved) return;
    await saved.prompt();
    const { outcome } = await saved.userChoice;
    if (outcome === "accepted") saved = null;
    setMode(detect());
  };
  return { mode, install };
}

/** Registers the offline fallback. Renders nothing. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

const noSubscribe = () => () => {};
const readDismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; } };

const IOS_STEPS = "In Safari, tap the Share button, then “Add to Home Screen”.";
const MANUAL_STEPS = "Open your browser's menu and choose “Install app” or “Add to Home screen”.";

/** The row on My account: installs the app where the browser allows it, and says how where it does not. */
export function InstallAppRow() {
  const { mode, install } = useInstall();
  return (
    <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-56 flex-1">
        <div className="text-ink">Put it on your phone</div>
        <div className="text-sm text-mute mt-0.5">
          {mode === "installed" ? "You are using the installed app." : mode === "ios" ? `${IOS_STEPS} It then opens full screen from its own icon.` : mode === "prompt" ? "Adds Renaissance Commerce to your home screen. It opens full screen from its own icon, with no app store." : `${MANUAL_STEPS} On an iPhone, use Safari's Share button.`}
        </div>
      </div>
      {mode === "prompt" && <button className="btn btn-primary" onClick={install}>Install app</button>}
      {mode === "installed" && <span className="text-sm text-good">Installed</span>}
    </div>
  );
}

/** A one-time nudge on Today, phones only, that goes away for good once dismissed or installed. */
export function InstallHint() {
  const { mode, install } = useInstall();
  // Read from the device, not from state: the server cannot know, so it renders nothing (hidden).
  const stored = useSyncExternalStore(noSubscribe, readDismissed, () => true);
  const [closed, setClosed] = useState(false);
  if (stored || closed || mode === "checking" || mode === "installed" || mode === "manual") return null;
  const dismiss = () => { setClosed(true); try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* private mode: it simply shows again next time */ } };
  return (
    <div className="md:hidden card-elev p-4 flex items-start gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-lg shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-ink">Add this to your home screen</div>
        <div className="text-xs text-mute mt-0.5">{mode === "ios" ? IOS_STEPS : "One tap, no app store. It opens full screen from its own icon."}</div>
        <div className="flex gap-2 mt-2.5">
          {mode === "prompt" && <button className="btn btn-primary" onClick={install}>Install</button>}
          <button className="btn btn-ghost" onClick={dismiss}>{mode === "ios" ? "Got it" : "Not now"}</button>
        </div>
      </div>
    </div>
  );
}
