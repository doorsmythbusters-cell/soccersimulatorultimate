import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isFlagAssetUrl, isPlaceholderFlag, placeholderFlag } from "./nation-free";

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

export const refreshCustomNationFlag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => {
    const id = String(d?.id ?? "").trim();
    if (!id) throw new Error("Choose a saved nation.");
    return { id };
  })
  .handler(async ({ data, context }) => {
    const { data: row, error: readError } = await context.supabase
      .from("custom_nations")
      .select("name, flag_url")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!row) throw new Error("That saved nation is no longer available.");
    const { findFreeNationFlag } = await import("./nation-ai.server");
    const found = await findFreeNationFlag(row.name);
    // Replace photos, maps and symbols even when no better flag exists.
    const flagUrl = found ?? (isFlagAssetUrl(row.flag_url) ? null : placeholderFlag(row.name));
    if (!flagUrl || flagUrl === row.flag_url || (isPlaceholderFlag(flagUrl) && isPlaceholderFlag(row.flag_url))) return { changed: false, flagUrl: row.flag_url };
    const { error } = await context.supabase.from("custom_nations").update({ flag_url: flagUrl }).eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { changed: true, flagUrl };
  });

export const deleteContinentNations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rows, error: readError } = await context.supabase
      .from("custom_nations")
      .select("id, name")
      .eq("user_id", context.userId);
    if (readError) throw new Error(readError.message);
    if (!rows || rows.length === 0) return { deleted: 0 };
    const { isSubdivisionName } = await import("./subdivisions");
    const toDelete = rows.filter((r) => isSubdivisionName(r.name)).map((r) => r.id);
    if (toDelete.length === 0) return { deleted: 0 };
    for (let i = 0; i < toDelete.length; i += 100) {
      const chunk = toDelete.slice(i, i + 100);
      await context.supabase.from("custom_nations").delete().in("id", chunk).eq("user_id", context.userId);
    }
    return { deleted: toDelete.length };
  });
