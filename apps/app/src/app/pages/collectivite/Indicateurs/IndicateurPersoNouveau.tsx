import { makeCollectiviteIndicateursUrl } from '@/app/app/paths';
import { INDICATEUR_TITRE_MAX_LENGTH } from '@/app/indicateurs/indicateurs/indicateur-titre.rules';
import { useCreateIndicateur } from '@/app/indicateurs/indicateurs/use-create-indicateur';
import { appLabels } from '@/app/labels/catalog';
import { INDICATEUR_PERIODICITE_OPTIONS } from '@/app/indicateurs/valeurs/indicateur-period-presentation';
import { Fiche } from '@/app/plans/fiches/data/use-get-fiche';
import ThematiquesDropdown from '@/app/shared/thematiques/thematiques.dropdown';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCollectiviteId } from '@tet/api/collectivites';
import {
  IndicateurPeriodiciteEnum,
  indicateurPeriodiciteValues,
} from '@tet/domain/indicateurs';
import {
  Alert,
  Button,
  Checkbox,
  Field,
  FormSectionGrid,
  Input,
  Select,
  Textarea,
} from '@tet/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, SubmitHandler, useForm } from 'react-hook-form';
import { z } from 'zod';

const validationSchema = z.object({
  titre: z
    .string()
    .min(1, appLabels.indicateurValidationTitreRequis)
    .max(INDICATEUR_TITRE_MAX_LENGTH, appLabels.indicateurValidationTitreMax),
  unite: z.string().optional(),
  commentaire: z.string().optional(),
  periodicite: z.enum(indicateurPeriodiciteValues),
});

type FormData = z.infer<typeof validationSchema>;

/** Affiche la page de création d'un indicateur personnalisé  */
const IndicateurPersoNouveau = ({
  fiche,
  isFavoriCollectivite,
  onClose,
}: {
  /** Fiche à laquelle rattacher le nouvel indicateur */
  fiche?: Fiche;
  isFavoriCollectivite?: boolean;
  onClose?: () => void;
}) => {
  const collectiviteId = useCollectiviteId();
  const router = useRouter();
  const ficheId = fiche?.id;
  const periodiciteOptions = INDICATEUR_PERIODICITE_OPTIONS;

  const { mutate: createIndicateur, isPending } = useCreateIndicateur({
    onSuccess: (indicateurId) => {
      // redirige vers la page de l'indicateur après la création
      const url = makeCollectiviteIndicateursUrl({
        collectiviteId,
        indicateurView: 'perso',
        indicateurId,
      });
      onClose?.();
      if (ficheId !== undefined) {
        window.open(url, '_blank');
      } else {
        router.push(url);
      }
    },
  });

  const [thematiqueIds, setThematiqueIds] = useState<number[]>(
    fiche?.thematiques?.map((item) => item.id) ?? []
  );

  /**
   * Peut recevoir un state initial qui rend la checkbox disabled si donné à la modale de création
   * sinon garde un état local
   */
  const [favoriCollectivite, setFavoriCollectivite] = useState(
    isFavoriCollectivite ?? false
  );

  const {
    register,
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<FormData>({
    mode: 'onChange',
    resolver: zodResolver(validationSchema),
    defaultValues: {
      titre: '',
      commentaire: '',
      unite: '',
      periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
    },
  });

  const onSave: SubmitHandler<FormData> = (data) => {
    const { titre, commentaire, unite, periodicite } = data;
    createIndicateur({
      collectiviteId,
      titre,
      commentaire: commentaire || '',
      thematiques: (thematiqueIds ?? []).map((id) => ({ id })),
      unite: unite || '',
      periodicite,
      ficheId,
      estFavori: favoriCollectivite,
    });
  };

  return (
    <form className="flex flex-col gap-8" onSubmit={handleSubmit(onSave)}>
      {/* Message d'information sur les indicateurs personnalisés */}
      <Alert description={appLabels.indicateurCreerAlertDescription} />

      {/* Champs du formulaire */}
      <FormSectionGrid>
        <div className="col-span-2 flex gap-6">
          <Field
            title={appLabels.champNomIndicateur}
            htmlFor="titre"
            className="w-[75%]"
          >
            <Input id="titre" type="text" {...register('titre')} />
          </Field>
          <Field
            title={appLabels.champUnite}
            htmlFor="unite"
            className="w-[25%]"
          >
            <Input id="unite" type="text" {...register('unite')} />
          </Field>
        </div>

        <Controller
          name="periodicite"
          control={control}
          render={({ field }) => (
            <Field
              title={appLabels.champPeriodiciteIndicateur}
              hint={appLabels.periodiciteImmuable}
              className="col-span-2"
            >
              <Select
                dataTest="indicateurs.creation.periodicite"
                values={field.value ?? ''}
                placeholder={appLabels.placeholderPeriodiciteIndicateur}
                options={periodiciteOptions}
                onChange={(value) => {
                  const option = periodiciteOptions.find(
                    (candidate) => candidate.value === value
                  );
                  if (option) field.onChange(option.value);
                }}
              />
            </Field>
          )}
        />

        <Field title={appLabels.thematique()} className="col-span-2">
          <ThematiquesDropdown
            values={thematiqueIds}
            onChange={setThematiqueIds}
          />
        </Field>

        <Field
          title={appLabels.champDescriptionMethodologie}
          htmlFor="commentaire"
          className="col-span-2"
        >
          <Textarea id="commentaire" {...register('commentaire')} />
        </Field>

        <Checkbox
          containerClassname="col-span-2"
          label={appLabels.indicateurCreerCheckboxFavoris}
          checked={favoriCollectivite}
          onChange={() => setFavoriCollectivite(!favoriCollectivite)}
          disabled={isFavoriCollectivite}
        />
      </FormSectionGrid>

      {/* Boutons de validation / annulation */}
      <div className="flex flex-row justify-end gap-4 mt-2">
        {onClose && (
          <Button variant="outlined" onClick={onClose}>
            {appLabels.annuler}
          </Button>
        )}
        <Button type="submit" data-test="ok" disabled={isPending || !isValid}>
          {isPending ? appLabels.enregistrementEnCours : appLabels.valider}
        </Button>
      </div>
    </form>
  );
};

export default IndicateurPersoNouveau;
