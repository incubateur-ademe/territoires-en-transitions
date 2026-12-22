import { RiCalendar2Line } from '@remixicon/react';
import { Button } from '@tet/ui';

export const BookDemoButton = ({
  label = 'Réserver une démo',
  href = 'https://calendly.com/territoiresentransitions/demo-fonctionnalite-plans-d-action',
}: {
  label?: string;
  href?: string;
}) => (
  <Button icon={<RiCalendar2Line />} variant="outlined" href={href}>
    {label}
  </Button>
);
