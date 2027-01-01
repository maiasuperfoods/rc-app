import { cookies } from "next/headers";
import type { Theme } from "@/components/theme-toggle";

export async function getTheme(): Promise<Theme> {
  const c = (await cookies()).get("rc_theme")?.value;
  // Light is the default; anyone who chose dark keeps it.
  return c === "dark" ? "dark" : "light";
}
