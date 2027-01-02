"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SETUP_LATER_COOKIE } from "./later";

export async function finishLater() {
  (await cookies()).set(SETUP_LATER_COOKIE, "1", { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 });
  redirect("/");
}
