'use client';

import { PeriodesTable } from '@/app/indicateurs/valeurs/periodes-table/periodes-table';
import type { SousIndicateursTableData } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { appLabels } from '@/app/labels/catalog';
import {
  COLLECTIVITE_SOURCE_ID,
  IndicateurPeriodes,
  type IndicateurPeriode,
  type Segmentation,
} from '@tet/domain/indicateurs';
import { uniq } from 'es-toolkit';
import { useRef, useState, type JSX } from 'react';
import { prepareIndicateurPeriodeData } from '../../../data/prepare-indicateur-periode-data';
import { EditCommentaireModal } from '../../../table/edit-commentaire-modal';
import { countCommentaires } from '../../../table/indicateur-periode-commentaires.rules';
import { useIndicateurPeriodeDeclaration } from '../../../table/use-indicateur-periode-declaration';
import { useRevealIndicateurPeriode } from '../../../table/use-reveal-indicateur-periode';
import {
  ConfirmDelete,
  type DeletedValeur,
} from '../../../table/confirm-delete';
import {
  LoadingState,
  StatusMessage,
} from '../../content/sous-indicateurs/sous-indicateurs-status';
import {
  hasValeursOnPeriode,
  toSousIndicateurTable,
  toTotalRowAccessors,
  type DetailWarning,
} from '../../content/sous-indicateurs/to-sous-indicateur-table-rows';
import { useSousIndicateurRowsExpansion } from '../../content/sous-indicateurs/use-sous-indicateur-rows-expansion';
import { useIndicateurActions } from '../../context/indicateur-actions.context';
import { useIndicateurChart } from '../../context/indicateur-chart.context';
import { useIndicateurData } from '../../context/indicateur-data.context';
import { useIndicateurSousIndicateursTable } from '../../context/indicateur-sous-indicateurs-table.context';
import { toValeursPropresTable } from './to-valeurs-propres-table';
import {
  listGroupingRowKeys,
  toBlankedGroupingRows,
} from './to-predefini-avec-enfants-table.rules';
import { toSourceGroupRow } from './to-source-group-row';
import { PrivateModeToggle } from '../../../table/private-mode-toggle';
import { IndicateurActionsRow } from '../../../table/indicateur-actions.row';
import {
  filterRowsBySegmentation,
  listPeriodesOfRows,
  listSourceGroups,
  toGroupRowKey,
  toGroupedTreeRows,
  toRowsOfSource,
  type SourceGroup,
} from './to-predefini-par-source-table.rules';

const NO_VALEURS_PROPRES = { periodes: [], sources: [] } as const;

const COLLECTIVITE_DETAIL_WARNING: DetailWarning = 'with-revert';

const doNothing = (): void => undefined;

type ReadyTableProps = {
  isReadonly: boolean;
  collectiviteId: number;
  data: SousIndicateursTableData;
};

const ReadyTable = ({
  isReadonly,
  collectiviteId,
  data,
}: ReadyTableProps): JSX.Element => {
  const { indicateur } = useIndicateurData();
  const { chartInfo } = useIndicateurChart();
  const { saveValeur: saveValeurPropre, updateIndicateur } =
    useIndicateurActions();
  const {
    useSaveSousIndicateurValeur,
    useDeclareSousIndicateursPeriodes,
    useDeleteSousIndicateursPeriode,
    useIndicateurPeriodeCommentaires,
    useSousIndicateursOpenData,
  } = useIndicateurSousIndicateursTable();
  const saveValeur = useSaveSousIndicateurValeur();
  const declarePeriodes = useDeclareSousIndicateursPeriodes();
  const deletePeriode = useDeleteSousIndicateursPeriode();
  const commentaires = useIndicateurPeriodeCommentaires();
  const { periodicite } = indicateur;

  const resultats = prepareIndicateurPeriodeData(
    chartInfo.data.valeurs.resultats
  );
  const objectifs = prepareIndicateurPeriodeData(
    chartInfo.data.valeurs.objectifs
  );
  const canWriteValeursPropres =
    !isReadonly &&
    !indicateur.sansValeurUtilisateur &&
    chartInfo.sourceFilter.avecDonneesCollectivite;
  const valeursPropres = indicateur.sansValeurUtilisateur
    ? NO_VALEURS_PROPRES
    : toValeursPropresTable({
        resultats,
        objectifs,
        periodicite,
        canWrite: canWriteValeursPropres,
        saveValeur: saveValeurPropre,
      });

  const indicateurIdsOfRows = uniq(data.rows.map((row) => row.indicateurId));
  const rowsOfSegmentation = filterRowsBySegmentation({
    rows: data.rows,
    segmentation: data.segmentation,
  });
  const openData = useSousIndicateursOpenData(
    uniq(rowsOfSegmentation.map((row) => row.indicateurId))
  );
  const groups = listSourceGroups({
    parentSources: valeursPropres.sources.map(({ source }) => ({
      key: source.key,
      sourceId: source.source.source,
      label: source.source.libelle,
    })),
    childrenOpenData: openData.values(),
    labels: {
      collectivite: appLabels.indicateurSousIndicateursTotalDonneesCollectivite,
      moyenne: appLabels.sourceMoyenne,
    },
  });
  const rowsOfGroup = ({ sourceId }: SourceGroup) =>
    sourceId === COLLECTIVITE_SOURCE_ID
      ? rowsOfSegmentation
      : toRowsOfSource({
          rows: rowsOfSegmentation,
          openDataByIndicateurId: openData,
          sourceId,
        });
  const tree = toGroupedTreeRows({ groups, rowsOfGroup });
  const { visibleRows, isExpanded, toggle } = useSousIndicateurRowsExpansion(
    tree.rows
  );

  const toCollectiviteTotalRow = ({ sourceId }: SourceGroup) => {
    if (sourceId !== COLLECTIVITE_SOURCE_ID) {
      return undefined;
    }
    return toTotalRowAccessors({
      data,
      periodicite,
      isReadonly: !canWriteValeursPropres,
      detailWarning: COLLECTIVITE_DETAIL_WARNING,
      saveValeur,
    });
  };

  const toGroupTable = (group: SourceGroup) => {
    const isCollectivite = group.sourceId === COLLECTIVITE_SOURCE_ID;
    const groupRowKey = toGroupRowKey(group.key);
    const rowKeysOfGroup = tree.rows.filter(
      ({ rowKey }) => tree.groupKeyByRowKey.get(rowKey) === group.key
    );
    const children = toSousIndicateurTable({
      data,
      hasTotalRow: false,
      detailWarning: isCollectivite ? COLLECTIVITE_DETAIL_WARNING : 'none',
      visibleRows: visibleRows.filter(
        ({ rowKey }) =>
          rowKey !== groupRowKey &&
          tree.groupKeyByRowKey.get(rowKey) === group.key
      ),
      periodicite,
      collectiviteId,
      isReadonly: isReadonly || !isCollectivite,
      saveValeur,
      requestDetachSousIndicateur: undefined,
      requestDeleteSousIndicateur: undefined,
      renameSousIndicateur: undefined,
      focusedNameIndicateurId: null,
      onNameEditingEnd: doNothing,
      isExpanded,
      onToggle: toggle,
      emptyLabel: isCollectivite
        ? undefined
        : appLabels.indicateurValeurSourceAbsente,
    });
    return {
      periodes: children.periodes,
      rows: [
        toSourceGroupRow({
          group,
          parentSource: valeursPropres.sources.find(
            ({ source }) => source.key === group.key
          ),
          childRows: rowKeysOfGroup.filter(
            ({ parentRowKey }) => parentRowKey === groupRowKey
          ),
          totalRow: toCollectiviteTotalRow(group),
          periodicite,
          isExpanded: isExpanded(groupRowKey),
          onToggle: () => toggle(groupRowKey),
          getColor: chartInfo.getColorBySourceId,
        }),
        ...toBlankedGroupingRows({
          rows: children.rows,
          groupingRowKeys: listGroupingRowKeys(rowKeysOfGroup),
        }),
      ],
    };
  };
  const groupTables = groups.map(toGroupTable);
  const periodesOfEnfants = groupTables[0]?.periodes ?? [];
  const periodesOfOpenData = groups
    .filter(({ sourceId }) => sourceId !== COLLECTIVITE_SOURCE_ID)
    .flatMap((group) =>
      listPeriodesOfRows({ rows: rowsOfGroup(group), periodicite })
    );
  const periodes = IndicateurPeriodes.merge(
    valeursPropres.periodes,
    periodesOfEnfants,
    periodesOfOpenData
  );
  const rows = groupTables.flatMap((table) => table.rows);

  const leafIndicateurIds = uniq(
    data.rows.filter((row) => !row.isExpandable).map((row) => row.indicateurId)
  );
  const declaration = useIndicateurPeriodeDeclaration({
    canWrite: !isReadonly,
    periodicite,
    existingPeriodes: periodes,
    declarePeriode: (periode) => declarePeriodes(leafIndicateurIds, [periode]),
    declarePeriodes: (newPeriodes) =>
      declarePeriodes(leafIndicateurIds, newPeriodes),
  });
  const periodeKeysWithValeursPropres = new Set(
    canWriteValeursPropres
      ? [...resultats.valeursExistantes, ...objectifs.valeursExistantes].map(
          ({ periode }) => IndicateurPeriodes.key(periode)
        )
      : []
  );
  const deletablePeriodeKeys = new Set([
    ...periodesOfEnfants.map(IndicateurPeriodes.key),
    ...periodeKeysWithValeursPropres,
  ]);
  const [periodeToDelete, setPeriodeToDelete] =
    useState<IndicateurPeriode | null>(null);
  const removePeriode = (periode: IndicateurPeriode): Promise<void> =>
    deletePeriode({
      indicateurIds: canWriteValeursPropres
        ? [indicateur.id, ...indicateurIdsOfRows]
        : indicateurIdsOfRows,
      periode,
    });
  const toDeletedValeur = (periode: IndicateurPeriode): DeletedValeur => {
    const periodeKey = IndicateurPeriodes.key(periode);
    const valeurPropre = canWriteValeursPropres
      ? resultats.valeursExistantes.find(
          (valeur) => IndicateurPeriodes.key(valeur.periode) === periodeKey
        )
      : undefined;
    const periodeCommentaires = commentaires.commentairesOf(periode);
    return {
      periode,
      resultat: valeurPropre?.resultat,
      objectif: valeurPropre?.objectif,
      resultatCommentaire: periodeCommentaires.resultat,
      objectifCommentaire: periodeCommentaires.objectif,
    };
  };
  const onDelete = (periode: IndicateurPeriode): void => {
    const needsConfirmation =
      hasValeursOnPeriode({ data, periode, periodicite }) ||
      periodeKeysWithValeursPropres.has(IndicateurPeriodes.key(periode)) ||
      countCommentaires(commentaires.commentairesOf(periode)) > 0;
    if (needsConfirmation) {
      setPeriodeToDelete(periode);
      return;
    }
    void removePeriode(periode);
  };
  const [commentedPeriode, setCommentedPeriode] =
    useState<IndicateurPeriode | null>(null);
  const canCommentPeriode = (periode: IndicateurPeriode): boolean =>
    commentaires.isReady &&
    canWriteValeursPropres &&
    periode.periodicite === periodicite;
  const hasPrivateMode =
    canWriteValeursPropres &&
    !!resultats.donneesCollectivite?.valeurs.some(
      (value) => value.valeur != null
    );
  const privatePeriode = indicateur.estConfidentiel
    ? resultats.periodeModePrive
    : undefined;
  const scrollRef = useRef<HTMLDivElement>(null);
  useRevealIndicateurPeriode(scrollRef, declaration.periodeToReveal, periodes);

  return (
    <>
      <PeriodesTable
        title={indicateur.titre}
        label={appLabels.indicateurSousIndicateursValeurs}
        unite={indicateur.unite}
        periodes={periodes}
        rows={rows}
        readonly={isReadonly}
        deletablePeriodeKeys={deletablePeriodeKeys}
        privatePeriodeKey={
          privatePeriode ? IndicateurPeriodes.key(privatePeriode) : undefined
        }
        addPeriode={declaration.addPeriode}
        scrollRef={scrollRef}
        commentaires={{
          isReadonly,
          countOf: (periode) =>
            countCommentaires(commentaires.commentairesOf(periode)),
          canComment: canCommentPeriode,
          onComment: setCommentedPeriode,
        }}
        onDelete={onDelete}
      />
      {hasPrivateMode && (
        <IndicateurActionsRow>
          <PrivateModeToggle
            isConfidentiel={indicateur.estConfidentiel ?? false}
            onChange={(estConfidentiel) =>
              updateIndicateur({ estConfidentiel })
            }
          />
        </IndicateurActionsRow>
      )}
      {declaration.modal}
      {commentedPeriode && (
        <EditCommentaireModal
          periodeLabel={IndicateurPeriodes.format(commentedPeriode)}
          commentaires={commentaires.commentairesOf(commentedPeriode)}
          openState={{
            isOpen: true,
            setIsOpen: () => setCommentedPeriode(null),
          }}
          isReadonly={!canCommentPeriode(commentedPeriode)}
          onChange={(periodeCommentaires) =>
            commentaires.save({
              periode: commentedPeriode,
              commentaires: periodeCommentaires,
            })
          }
        />
      )}
      {periodeToDelete && (
        <ConfirmDelete
          valeur={toDeletedValeur(periodeToDelete)}
          unite={indicateur.unite}
          onDismissConfirm={(isConfirmed) => {
            if (isConfirmed) {
              void removePeriode(periodeToDelete);
            }
            setPeriodeToDelete(null);
          }}
        />
      )}
    </>
  );
};

export const IndicateurPredefiniAvecEnfantsTable = ({
  isReadonly,
  segmentation,
}: {
  isReadonly: boolean;
  segmentation: Segmentation | undefined;
}): JSX.Element => {
  const { indicateur } = useIndicateurData();
  const { useSousIndicateursTable } = useIndicateurSousIndicateursTable();
  const state = useSousIndicateursTable(indicateur.id, {
    withTotals: true,
    segmentation,
  });

  if (state.status === 'loading') {
    return <LoadingState />;
  }
  if (state.status === 'error') {
    return (
      <StatusMessage role="alert">
        {appLabels.indicateurSousIndicateursErreur}
      </StatusMessage>
    );
  }

  return (
    <ReadyTable
      isReadonly={isReadonly}
      collectiviteId={state.collectiviteId}
      data={state.data}
    />
  );
};
