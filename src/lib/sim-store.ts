import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { NATIONS, sortByName, type Nation } from "./nations";
import { parseRecords, RECORDS_KEY, type Records } from "./engine";
import { uniqueNations } from "./nation-roster";

export type CustomRow = {
  id: string;
  name: string;
  short: string;
  flag_url: string;
  attack: number;
  defense: number;
  form: number;
};

export const rowToNation = (r: CustomRow): Nation => ({
  id: `c-${r.id}`,
  name: r.name,
  short: r.short,
  flag: "",
  flagUrl: r.flag_url,
  custom: true,
  color: "",
  attack: r.attack,
  defense: r.defense,
  form: r.form,
});

export function useCustomNations() {
  const [user, setUser] = useState<User | null>(null);
  const [rows, setRows] = useState<CustomRow[]>([]);
  const reload = async () => {
    const { data } = await supabase.from("custom_nations").select("*").order("created_at");
    setRows((data as CustomRow[] | null) ?? []);
  };
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data } = supabase.auth.onAuthStateChange((ev, session) => {
      if (["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED", "INITIAL_SESSION"].includes(ev)) setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (user) reload();
    else setRows([]);
  }, [user]);
  const all = sortByName(uniqueNations([...NATIONS, ...rows.map(rowToNation)]));
  return { user, rows, reload, all };
}

export function loadRecords(): Records {
  try {
    return parseRecords(localStorage.getItem(RECORDS_KEY) ?? localStorage.getItem("matchday-simulated-records-v1"));
  } catch {
    return {};
  }
}
export function saveRecords(r: Records) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(r));
  } catch {
    /* ignore */
  }
}
