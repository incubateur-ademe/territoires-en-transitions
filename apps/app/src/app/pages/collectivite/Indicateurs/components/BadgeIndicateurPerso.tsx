import { RiUserLine } from '@remixicon/react';
import { Badge } from '@tet/ui';

const BadgeIndicateurPerso = () => {
  return (
    <Badge
      title="Indicateur personnalisé"
      variant="success"
      type="outlined"
      size="sm"
      iconPosition="left"
      icon={<RiUserLine />}
    />
  );
};

export default BadgeIndicateurPerso;
