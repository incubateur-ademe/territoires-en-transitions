import { Button } from '@tet/ui';

const formatNombre = Intl.NumberFormat('fr');

type Props = {
  id?: string;
  nombre: number;
  sousTitre: string;
  onReinitialiser?: () => void;
};

export const VueNationaleResultatsEntete = ({
  id,
  nombre,
  sousTitre,
  onReinitialiser,
}: Props) => (
  <div className="flex items-start justify-between gap-4 px-1">
    <div className="flex flex-col">
      <h2
        id={id}
        className="text-lg leading-6 font-bold text-primary-9 mb-0"
        aria-live="polite"
      >
        {`${formatNombre.format(nombre)} ${
          nombre > 1 ? 'résultats' : 'résultat'
        }`}
      </h2>
      <span className="text-xs text-grey-8">{sousTitre}</span>
    </div>
    {onReinitialiser && (
      <Button variant="underlined" size="sm" onClick={onReinitialiser}>
        Réinitialiser
      </Button>
    )}
  </div>
);
