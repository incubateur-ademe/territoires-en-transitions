import { test } from 'tests/main.fixture';
import {
  registerTotauxScenarios,
  YEAR,
} from './sous-indicateurs-totaux.scenarios';

const PARENT = 'cae_2.f';
const CHILD_FA = 'cae_2.fa';
const CHILD_FB = 'cae_2.fb';
const CHILD_FB_TITRE = 'Autres usages';

test.describe("Total d'un indicateur prédéfini avec sous-indicateurs", () => {
  let collectiviteId: number;
  let addResultat: (
    identifiantReferentiel: string,
    resultat: number
  ) => Promise<void>;

  test.beforeEach(async ({ page, collectivites, indicateurs }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    collectiviteId = collectivite.data.id;
    addResultat = (identifiantReferentiel, resultat) =>
      indicateurs.addResultats(user, {
        collectiviteId,
        identifiantReferentiel,
        valeurs: [{ dateValeur: `${YEAR}-01-01`, resultat }],
      });
    await page.goto('/');
  });

  registerTotauxScenarios({
    seed: async ({ parent, firstChild, secondChild }) => {
      for (const [identifiantReferentiel, resultat] of [
        [PARENT, parent],
        [CHILD_FA, firstChild],
        [CHILD_FB, secondChild],
      ] as const) {
        if (resultat !== undefined) {
          await addResultat(identifiantReferentiel, resultat);
        }
      }
    },
    goto: (pom) => pom.gotoPredefini(collectiviteId, PARENT),
    totalRowOf: (pom) => pom.collectiviteGroupRow(),
    secondChildRowOf: async (pom) => {
      await pom.expandCollectiviteGroup();
      return pom.row(CHILD_FB_TITRE);
    },
  });
});
