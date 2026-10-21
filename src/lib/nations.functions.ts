import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const addCustomNation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { name: string; flagUrl?: string | undefined }) => {
    const name = String(d?.name ?? "").trim();
    if (!name || name.length > 80) throw new Error("Enter a nation name.");
    const flagUrl = String(d?.flagUrl ?? "").trim();
    if (flagUrl && !/^https:\/\/\S+$/i.test(flagUrl)) throw new Error("Flag link must start with https://");
    return { name, flagUrl: flagUrl || undefined };
  })
  .handler(async ({ data, context }) => {
    const { identifyNation } = await import("./nation-ai.server");
    const n = await identifyNation(data.name, data.flagUrl);
    const { error } = await context.supabase.from("custom_nations").insert({ ...n, user_id: context.userId });
    if (error) throw new Error(error.message);
    return n;
  });
