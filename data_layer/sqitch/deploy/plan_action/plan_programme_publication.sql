BEGIN;

DROP TABLE IF EXISTS public.electrification_data_selection;

CREATE TABLE public.plan_programme_catalogue (
    reference_programme text NOT NULL CHECK (btrim(reference_programme) <> ''),
    version text NOT NULL CHECK (btrim(version) <> ''),
    active boolean NOT NULL DEFAULT true,
    revision uuid NOT NULL DEFAULT gen_random_uuid(),
    published_at timestamptz NOT NULL,
    published_by text,
    source_revision text,
    workflow_run text,
    activated_at timestamptz NOT NULL,
    activated_by text,
    activation_source_revision text,
    activation_workflow_run text,
    source text,
    data jsonb NOT NULL CHECK (
        jsonb_typeof(data) = 'object'
        AND NOT data ?| ARRAY['version', 'source', 'laureats']
    ),
    PRIMARY KEY (reference_programme, version)
);
CREATE UNIQUE INDEX plan_programme_catalogue_actif
    ON public.plan_programme_catalogue (reference_programme) WHERE active;

CREATE TABLE public.plan_programme_liste_laureats (
    reference_programme text NOT NULL CHECK (btrim(reference_programme) <> ''),
    version text NOT NULL CHECK (btrim(version) <> ''),
    active boolean NOT NULL DEFAULT true,
    revision uuid NOT NULL DEFAULT gen_random_uuid(),
    published_at timestamptz NOT NULL,
    published_by text,
    source_revision text,
    workflow_run text,
    activated_at timestamptz NOT NULL,
    activated_by text,
    activation_source_revision text,
    activation_workflow_run text,
    source text NOT NULL CHECK (btrim(source) <> ''),
    valid_from timestamptz NOT NULL,
    valid_until timestamptz CHECK (valid_until > valid_from),
    PRIMARY KEY (reference_programme, version)
);
CREATE UNIQUE INDEX plan_programme_liste_laureats_active
    ON public.plan_programme_liste_laureats (reference_programme) WHERE active;

CREATE TABLE public.plan_programme_laureat (
    reference_programme text NOT NULL,
    version text NOT NULL,
    collectivite_id integer NOT NULL REFERENCES public.collectivite (id) ON DELETE RESTRICT,
    reference_externe text NOT NULL CHECK (btrim(reference_externe) <> ''),
    position integer NOT NULL CHECK (position >= 0),
    PRIMARY KEY (reference_programme, version, collectivite_id),
    UNIQUE (reference_programme, version, reference_externe),
    UNIQUE (reference_programme, version, position),
    FOREIGN KEY (reference_programme, version)
        REFERENCES public.plan_programme_liste_laureats (reference_programme, version)
        ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

-- Seuls l'état actif et l'audit de la dernière activation peuvent évoluer.
-- Le backend se connecte aussi avec le rôle propriétaire des tables.
CREATE FUNCTION public.protect_plan_programme_publication() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    activation_fields CONSTANT text[] := ARRAY['active', 'revision', 'activated_at',
        'activated_by', 'activation_source_revision', 'activation_workflow_run'];
BEGIN
    IF to_jsonb(OLD) - activation_fields IS DISTINCT FROM to_jsonb(NEW) - activation_fields THEN
        RAISE EXCEPTION 'Une version de programme publiée ne peut pas être modifiée';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER immutable_plan_programme_catalogue BEFORE UPDATE ON public.plan_programme_catalogue
    FOR EACH ROW EXECUTE FUNCTION public.protect_plan_programme_publication();
CREATE TRIGGER immutable_plan_programme_liste BEFORE UPDATE ON public.plan_programme_liste_laureats
    FOR EACH ROW EXECUTE FUNCTION public.protect_plan_programme_publication();

-- Les membres sont insérés avant la liste dans la même transaction, d'où
-- la clé différée. La création de la liste fige aussi une liste vide.
CREATE FUNCTION public.protect_plan_programme_laureat() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' OR EXISTS (
        SELECT FROM public.plan_programme_liste_laureats
        WHERE reference_programme = coalesce(NEW.reference_programme, OLD.reference_programme)
          AND version = coalesce(NEW.version, OLD.version)
    ) THEN
        RAISE EXCEPTION 'Les membres d''une liste publiée ne peuvent pas être modifiés';
    END IF;
    RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER immutable_plan_programme_laureat
    BEFORE INSERT OR UPDATE OR DELETE ON public.plan_programme_laureat
    FOR EACH ROW EXECUTE FUNCTION public.protect_plan_programme_laureat();

ALTER TABLE public.plan_programme_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_programme_liste_laureats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_programme_laureat ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_programme_catalogue, public.plan_programme_liste_laureats,
    public.plan_programme_laureat FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.plan_programme_catalogue, public.plan_programme_liste_laureats,
    public.plan_programme_laureat TO service_role;
GRANT UPDATE (active, revision, activated_at, activated_by, activation_source_revision, activation_workflow_run)
    ON public.plan_programme_catalogue, public.plan_programme_liste_laureats TO service_role;

COMMIT;
