-- Deploy tet:indicateur/optimiser-validation-formules to pg
-- requires: indicateur/periodicite_formules

BEGIN;

CREATE OR REPLACE FUNCTION private.verifier_periodicite_dependances_formule_trigger()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog
AS $$
DECLARE
    indicateur_id_a_verifier integer;
    sources_a_verifier text[];
BEGIN
    IF TG_OP = 'INSERT' THEN
        indicateur_id_a_verifier := NEW.id;
        sources_a_verifier := ARRAY[lower(NEW.identifiant_referentiel)];
    ELSIF TG_OP = 'DELETE' THEN
        sources_a_verifier := ARRAY[lower(OLD.identifiant_referentiel)];
    ELSE
        -- L'import assigne valeur_calcule même quand seule la version change.
        IF (OLD.id, OLD.identifiant_referentiel, OLD.periodicite, OLD.valeur_calcule)
           IS NOT DISTINCT FROM
           (NEW.id, NEW.identifiant_referentiel, NEW.periodicite, NEW.valeur_calcule)
        THEN
            RETURN NULL;
        END IF;

        indicateur_id_a_verifier := NEW.id;
        sources_a_verifier := ARRAY[
            lower(OLD.identifiant_referentiel),
            lower(NEW.identifiant_referentiel)
        ];
    END IF;

    sources_a_verifier := array_remove(sources_a_verifier, NULL);

    PERFORM private.verifier_periodicite_dependances_formule(
        indicateur_id_a_verifier,
        sources_a_verifier
    );

    RETURN NULL;
END;
$$;

COMMIT;
