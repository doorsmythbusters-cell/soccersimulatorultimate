CREATE TABLE public.custom_nations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  short text NOT NULL,
  flag_url text NOT NULL,
  attack int NOT NULL DEFAULT 50,
  defense int NOT NULL DEFAULT 50,
  form int NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_nations TO authenticated;
GRANT ALL ON public.custom_nations TO service_role;
ALTER TABLE public.custom_nations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.custom_nations FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.custom_nations FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own update" ON public.custom_nations FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own delete" ON public.custom_nations FOR DELETE TO authenticated USING (auth.uid() = user_id);