-- Deploy tet:demarche/pcaet_avancement_public to pg
-- requires: demarche/pcaet_notification_adoption_rattrapage

BEGIN;

CREATE TABLE public.pcaet_avancement_public (
    collectivite_id         integer     PRIMARY KEY REFERENCES public.collectivite(id) ON DELETE CASCADE,
    status                  text        NOT NULL,
    transmitted_at          date        NULL,
    adopted_at              date        NULL,
    service_collectivite_id integer     NULL REFERENCES public.collectivite(id) ON DELETE SET NULL,
    modified_at             timestamptz NOT NULL DEFAULT now(),
    modified_by             uuid        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT pcaet_avancement_public_status CHECK (
        status IN ('en_elaboration', 'transmis_pour_avis', 'instruit', 'adopte')
    ),
    CONSTRAINT pcaet_avancement_public_date_requise CHECK (
        (status <> 'transmis_pour_avis' OR transmitted_at IS NOT NULL)
        AND (status <> 'adopte' OR adopted_at IS NOT NULL)
    )
);

CREATE TABLE public.pcaet_avancement_public_historique (
    id                      integer     PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    collectivite_id         integer     NOT NULL REFERENCES public.collectivite(id) ON DELETE CASCADE,
    status                  text        NULL,
    transmitted_at          date        NULL,
    adopted_at              date        NULL,
    service_collectivite_id integer     NULL REFERENCES public.collectivite(id) ON DELETE SET NULL,
    created_at              timestamptz NOT NULL DEFAULT now(),
    created_by              uuid        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT pcaet_avancement_public_historique_status CHECK (
        status IS NULL
        OR status IN ('en_elaboration', 'transmis_pour_avis', 'instruit', 'adopte')
    )
);

CREATE INDEX pcaet_avancement_public_historique_collectivite_id_idx
    ON public.pcaet_avancement_public_historique (collectivite_id);

COMMENT ON TABLE public.pcaet_avancement_public IS 'Avancement du PCAET d''une collectivité saisi par la DGEC ou une DREAL pour la carte publique. Lu avec les démarches : le statut le plus avancé est affiché.';
COMMENT ON TABLE public.pcaet_avancement_public_historique IS 'Journal des saisies de pcaet_avancement_public ; status null : saisie effacée.';

ALTER TABLE public.pcaet_avancement_public ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pcaet_avancement_public_historique ENABLE ROW LEVEL SECURITY;

COMMIT;
