import { getContext } from "@/lib/data";
import { Empty, PageHeader } from "@/components/ui";
import { resolveAnthropicKey } from "@/lib/integrations/anthropic";
import { redactionConfigured } from "@/lib/davinci";
import { DaVinciChat } from "./chat";

export const metadata = { title: "Da Vinci" };

// Retrieval plus a web search plus a long answer runs well past the platform default.
export const maxDuration = 60;

export default async function DaVinciPage() {
  const ctx = await getContext({ requireTenant: true });
  const threads = await ctx.db.davinciThreads(ctx.tenant!.id, ctx.user.id);
  const key = ctx.demo ? null : await resolveAnthropicKey(ctx.tenant!.id);
  const ready = Boolean(key) && redactionConfigured();

  return (
    <>
      <PageHeader
        title="Da Vinci"
        subtitle="Ask anything about building and scaling your brand. Answers come from the course first, then from everything else known about ecommerce and direct response."
      />
      {ready ? (
        <DaVinciChat threads={threads} />
      ) : (
        <Empty
          title="Not switched on yet"
          body={
            key
              ? "Da Vinci is waiting on one piece of setup from your coach before it can answer from the course material."
              : "Da Vinci needs a Claude API key before it can answer. Connect your own on the Connections page, or ask your coach to add one."
          }
          action={key ? { href: "/knowledge-base", label: "Browse the course" } : { href: "/integrations", label: "Open Connections" }}
        />
      )}
    </>
  );
}
