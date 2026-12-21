BEGIN;

LOCK TABLE public.plan_programme_catalogue, public.plan_programme_liste_laureats,
    public.plan_programme_laureat IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM public.plan_programme_catalogue)
        OR EXISTS (SELECT FROM public.plan_programme_liste_laureats) THEN
        RAISE EXCEPTION 'Des versions de programme sont encore présentes';
    END IF;
END $$;

DROP TABLE public.plan_programme_laureat, public.plan_programme_liste_laureats,
    public.plan_programme_catalogue;
DROP FUNCTION public.protect_plan_programme_laureat();
DROP FUNCTION public.protect_plan_programme_publication();

-- Recrée la sélection vide et ses droits d'origine.
CREATE TABLE public.electrification_data_selection (
  kind text PRIMARY KEY CHECK (kind IN ('catalogue', 'laureats')),
  version text NOT NULL CHECK (length(trim(version)) > 0),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  metadata jsonb NOT NULL CHECK (jsonb_typeof(metadata) = 'object')
);

COMMENT ON TABLE public.electrification_data_selection IS
  'Selection transactionnelle des versions immuables du catalogue et des laureats Electrification.';

ALTER TABLE public.electrification_data_selection ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.electrification_data_selection FROM anon, authenticated;
GRANT ALL ON public.electrification_data_selection TO service_role;

COMMIT;
