"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { switchTenant } from "@/app/actions";
import { saveName, signOutElsewhere } from "./actions";

export function NameForm({ name, locked }: { name: string; locked: string | null }) {
  const [state, action, pending] = useActionState(saveName, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="block flex-1 min-w-56">
        <span className="label block mb-1.5">Name</span>
        <input className="input" name="name" defaultValue={name} disabled={Boolean(locked)} autoComplete="name" maxLength={80} required />
      </label>
      {!locked && <button className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>}
      <div className="basis-full text-xs" aria-live="polite">
        {locked ? <span className="text-mute">{locked}</span> : state.error ? <span className="text-bad">{state.error}</span> : state.ok ? <span className="text-good">Saved.</span> : <span className="text-mute">Shown in the greeting on Today and to your coach.</span>}
      </div>
    </form>
  );
}

export function SignOutElsewhere() {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<{ ok?: boolean; error?: string } | null>(null);
  return (
    <div className="text-right">
      <button className="btn btn-ghost" disabled={pending || res?.ok} onClick={() => start(async () => setRes(await signOutElsewhere()))}>{pending ? "Signing out…" : res?.ok ? "Done" : "Sign out other devices"}</button>
      {res?.error && <div className="text-xs text-bad mt-1">{res.error}</div>}
    </div>
  );
}

export function OpenBrand({ id, to = "/" }: { id: string; to?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-ghost" disabled={pending} onClick={() => start(async () => { await switchTenant(id); router.push(to); router.refresh(); })}>
      {pending ? "Opening…" : "Open"}
    </button>
  );
}
