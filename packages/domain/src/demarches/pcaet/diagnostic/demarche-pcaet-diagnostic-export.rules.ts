import { IndicateurPeriodes } from '../../../indicateurs';
import {
  PCAET_DIAGNOSTIC_EXPORT_VERSION,
  type PcaetDiagnosticExport,
  type PcaetDiagnosticExportIndicateur,
  type PcaetDiagnosticExportValeur,
  type PcaetDiagnosticExportVulnerabilite,
} from './demarche-pcaet-diagnostic-export.schema';
import { buildPcaetDiagnosticIndicateurTables } from './demarche-pcaet-diagnostic-tables.rules';
import type {
  PcaetDiagnostic,
  PcaetDiagnosticVulnerabilite,
} from './demarche-pcaet-diagnostic.schema';
import type { DemarchePcaetVulnerabiliteThematique } from './demarche-pcaet-vulnerabilite.schema';

/**
 * Le diagnostic d'un dépôt mis à la forme de ses données figées, en suivant ce
 * que montre l'écran.
 *
 * Une ligne par ligne saisissable, dans l'ordre des tables de l'écran
 * (`buildPcaetDiagnosticIndicateurTables`), sous le libellé qu'elle y porte et
 * rangée sous les titres de l'écran : volet, section, table. Une ligne dont la
 * définition n'est pas servie est ignorée ; une ligne présente dans deux tables
 * n'est reprise qu'une fois.
 *
 * Les agrégats (indicateur du volet, d'un polluant) ne sont pas des lignes de
 * l'écran : ni eux ni leurs éventuelles valeurs ne sont repris.
 *
 * Un indicateur déclaré non applicable garde sa ligne, sans ses valeurs,
 * saisies avant la déclaration.
 */
export const toPcaetDiagnosticExport = (
  diagnostic: PcaetDiagnostic
): PcaetDiagnosticExport => ({
  version: PCAET_DIAGNOSTIC_EXPORT_VERSION,
  indicateurs: toIndicateurs(diagnostic),
  vulnerabilite: toVulnerabilite(diagnostic.vulnerabilite),
});

/**
 * Le diagnostic a-t-il de quoi remplir un classeur ? Au moins une valeur
 * d'indicateur ou une ligne de vulnérabilité renseignée. Chaque thématique a
 * sa ligne, même vierge : la présence d'une ligne ne dit rien.
 */
export const hasPcaetDiagnosticExportData = ({
  indicateurs,
  vulnerabilite,
}: PcaetDiagnosticExport): boolean =>
  indicateurs.some(({ valeurs }) => valeurs.length > 0) ||
  vulnerabilite.some(
    (ligne) =>
      ligne.niveauActuel !== null ||
      ligne.niveau2050 !== null ||
      ligne.niveau2100 !== null ||
      Boolean(ligne.objectifs2050?.trim()) ||
      Boolean(ligne.objectifs2100?.trim())
  );

const toIndicateurs = (
  diagnostic: PcaetDiagnostic
): PcaetDiagnosticExportIndicateur[] => {
  const definitionsByIdentifiant = new Map(
    diagnostic.indicateurDefinitions.map((definition) => [
      definition.identifiantReferentiel,
      definition,
    ])
  );
  const valeursByIndicateurId = groupValeursByIndicateurId(diagnostic);
  const exportes = new Set<number>();
  const indicateurs: PcaetDiagnosticExportIndicateur[] = [];

  for (const config of diagnostic.indicateurParentConfigs) {
    for (const table of buildPcaetDiagnosticIndicateurTables(config)) {
      for (const { indicateurDefinitionId, label } of table.rows) {
        const definition = definitionsByIdentifiant.get(indicateurDefinitionId);
        if (!definition || exportes.has(definition.id)) continue;
        exportes.add(definition.id);

        const applicable = definition.isApplicable !== false;
        indicateurs.push({
          identifiant: indicateurDefinitionId,
          label,
          volet: config.label,
          section: table.section,
          table: table.title,
          unite: definition.unite,
          applicable,
          valeurs: applicable
            ? valeursByIndicateurId.get(definition.id) ?? []
            : [],
        });
      }
    }
  }
  return indicateurs;
};

/**
 * Les valeurs renseignées de chaque indicateur, par année croissante. Toutes
 * portent la source `pcaet-collectivite` de la démarche : une seule par année.
 */
const groupValeursByIndicateurId = ({
  indicateurValeurs,
}: PcaetDiagnostic): Map<number, PcaetDiagnosticExportValeur[]> => {
  const byIndicateurId = new Map<number, PcaetDiagnosticExportValeur[]>();
  for (const { indicateurDefinition, indicateurValeur } of indicateurValeurs) {
    const { resultat, objectif, periodicite, dateValeur } = indicateurValeur;
    if (!indicateurDefinition || (resultat === null && objectif === null)) {
      continue;
    }
    const valeurs = byIndicateurId.get(indicateurDefinition.id) ?? [];
    valeurs.push({
      annee: IndicateurPeriodes.toAnnualYear(
        periodicite,
        dateValeur,
        'Le diagnostic PCAET'
      ),
      resultat,
      objectif,
    });
    byIndicateurId.set(indicateurDefinition.id, valeurs);
  }
  for (const valeurs of byIndicateurId.values()) {
    valeurs.sort((a, b) => a.annee - b.annee);
  }
  return byIndicateurId;
};

const toVulnerabilite = ({
  thematiques,
  lignes,
}: PcaetDiagnosticVulnerabilite): PcaetDiagnosticExportVulnerabilite[] => {
  const lignesByThematique = new Map(
    lignes.map((ligne) => [ligne.thematiqueId, ligne])
  );
  return orderThematiques(thematiques).map(({ thematique, parent }) => {
    const ligne = lignesByThematique.get(thematique.id);
    return {
      code: thematique.code,
      thematique: parent?.label ?? thematique.label,
      sousThematique: parent ? thematique.label : null,
      niveauActuel: ligne?.niveauMaintenant ?? null,
      niveau2050: ligne?.niveau2050 ?? null,
      niveau2100: ligne?.niveau2100 ?? null,
      objectifs2050: ligne?.objectifs2050 ?? null,
      objectifs2100: ligne?.objectifs2100 ?? null,
    };
  });
};

/**
 * Même ordre qu'à l'écran : celui des thématiques, chaque sous-thématique
 * ramenée derrière sa parente. Une sous-thématique dont la parente n'est pas
 * servie remonte à la racine plutôt que de disparaître.
 */
const orderThematiques = (
  thematiques: DemarchePcaetVulnerabiliteThematique[]
): {
  thematique: DemarchePcaetVulnerabiliteThematique;
  parent: DemarchePcaetVulnerabiliteThematique | null;
}[] => {
  const thematiquesById = new Map(thematiques.map((t) => [t.id, t]));
  const isRattachee = (t: DemarchePcaetVulnerabiliteThematique) =>
    t.parentId !== null && thematiquesById.has(t.parentId);

  return thematiques
    .filter((t) => !isRattachee(t))
    .flatMap((racine) => [
      { thematique: racine, parent: null },
      ...thematiques
        .filter((t) => t.parentId === racine.id)
        .map((enfant) => ({ thematique: enfant, parent: racine })),
    ]);
};
