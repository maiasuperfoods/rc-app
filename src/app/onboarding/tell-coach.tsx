"use client";
import { useState, useTransition } from "react";
import { tellCoach } from "./actions";

export function TellCoach() {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Awaited<ReturnType<typeof tellCoach>> | null>(null);
  if (res?.sent || res?.already) {
    return <div className="rounded-lg bg-good-dim text-good text-sm px-3 py-2">{res.sent ? "Sent. Your coach has your email address and knows you are waiting." : "Already sent today. Your coach has your email address."}</div>;
  }
  return (
    <div className="text-right">
      <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => setRes(await tellCoach()))}>{pending ? "Sending…" : "Tell my coach"}</button>
      {res?.error && <div className="text-xs text-bad mt-1.5 text-left" role="alert">{res.error}</div>}
    </div>
  );
}
