'use client';

import { IndicateurValeurRequiseMarker } from '../../../indicateurs/valeurs-grid/indicateur-valeur-requise.marker';
import { viewsLabels } from '../../../labels/catalog';
import {
  DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS,
  demarchePcaetVulnerabiliteNiveauValues,
  isVulnerabiliteObjectifRequis,
  OBJECTIFS_MAX_LENGTH,
  VULNERABILITE_THEMATIQUE_LABEL_MAX,
  type DemarchePcaetVulnerabilite,
  type DemarchePcaetVulnerabiliteNiveau,
  type DemarchePcaetVulnerabiliteThematique,
} from '@tet/domain/demarches';
import {
  Badge,
  Button,
  InfoTooltip,
  Input,
  Modal,
  ModalFooterOKCancel,
  Select,
  Table,
  TableCell,
  TableCellTextarea,
  TableHead,
  TableHeaderCell,
  TableRow,
  TableTreeBranch,
  TableTreeToggle,
  TableTreeTogglePlaceholder,
  tableTreeChildIndentClassName,
  type TableCellProps,
} from '@tet/ui';
import { cn } from '@tet/ui/utils/cn';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import type {
  AddThematiqueFailure,
  DiagnosticVulnerabiliteEdition,
} from './diagnostic.edition';
import { DEMARCHE_PCAET_VULNERABILITE_NIVEAU_VARIANTS } from './vulnerabilite-niveau.variants';
import {
  NIVEAU_COLUMNS,
  OBJECTIF_COLUMNS,
  toVulnerabiliteRows,
  type VulnerabiliteRow,
} from './vulnerabilite-table.rules';

type InlineEditRenderArgs = Parameters<
  NonNullable<NonNullable<TableCellProps['edit']>['renderOnEdit']>
>[0];
type InlineEditOpenState = InlineEditRenderArgs['openState'];

const niveauOptions = demarchePcaetVulnerabiliteNiveauValues.map((niveau) => ({
  value: niveau,
  label: DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS[niveau],
}));

const NiveauBadge = ({
  niveau,
}: {
  niveau: DemarchePcaetVulnerabiliteNiveau;
}) => (
  <Badge
    title={DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS[niveau]}
    variant={DEMARCHE_PCAET_VULNERABILITE_NIVEAU_VARIANTS[niveau]}
    size="sm"
    uppercase={true}
    trim={false}
  />
);

const NiveauSelect = ({
  value,
  onChange,
  openState,
}: {
  value: DemarchePcaetVulnerabiliteNiveau | null;
  onChange: (next: DemarchePcaetVulnerabiliteNiveau | null) => void;
  openState?: InlineEditOpenState;
}) => (
  <Select
    values={value ?? undefined}
    options={niveauOptions}
    onChange={(v) => {
      // Le Select appelle onChange(undefined) quand on reclique la valeur
      // déjà sélectionnée. On convertit cela en null pour effacer le niveau.
      onChange(v ? (v as DemarchePcaetVulnerabiliteNiveau) : null);
    }}
    inlineEdit
    openState={openState}
    custom={{
      renderOptionItem: (item) => (
        <NiveauBadge niveau={item.value as DemarchePcaetVulnerabiliteNiveau} />
      ),
    }}
  />
);

/** Séparateurs verticaux, comme sur le tableau des pièces attendues. */
const cellBorderClassName = 'border-r border-grey-4';

/**
 * Cellule de niveau. Vide au repos, avec une affordance atténuée plutôt
 * qu'invisible : au survol seul, seize lignes de cellules paraissaient
 * inertes sur écran tactile.
 */
const NiveauCell = ({
  thematiqueLabel,
  horizonLabel,
  niveau,
  isRequis,
  isReadonly,
  onChange,
}: {
  thematiqueLabel: string;
  horizonLabel: string;
  niveau: DemarchePcaetVulnerabiliteNiveau | null;
  /** Niveau attendu et pas encore saisi. */
  isRequis: boolean;
  isReadonly: boolean;
  onChange: (next: DemarchePcaetVulnerabiliteNiveau | null) => void;
}) => (
  <TableCell
    className={cn('group/niveau', cellBorderClassName)}
    canEdit={!isReadonly}
    // Sans nom composé, les 48 cellules du tableau sont homonymes au lecteur
    // d'écran : ni la thématique ni l'horizon ne ressortent du badge seul.
    aria-label={viewsLabels.demarcheVulnerabiliteCelluleNiveau({
      thematique: thematiqueLabel,
      horizon: horizonLabel,
      niveau:
        niveau === null
          ? viewsLabels.demarcheVulnerabiliteNiveauNonRenseigne
          : DEMARCHE_PCAET_VULNERABILITE_NIVEAU_LABELS[niveau],
      isRequis,
    })}
    edit={{
      renderOnEdit: ({ openState }) => (
        <NiveauSelect
          value={niveau}
          openState={openState}
          onChange={(next) => {
            onChange(next);
            openState.setIsOpen(false);
          }}
        />
      ),
    }}
  >
    {niveau !== null ? (
      <NiveauBadge niveau={niveau} />
    ) : (
      <span className="flex items-center gap-1">
        <span
          aria-hidden
          className="text-sm text-grey-8 opacity-60 transition-opacity group-hover/niveau:opacity-100 group-focus-visible/niveau:opacity-100"
        >
          {isReadonly ? '' : viewsLabels.demarcheVulnerabiliteAjouterNiveau}
        </span>
        {isRequis && <IndicateurValeurRequiseMarker />}
      </span>
    )}
  </TableCell>
);

/**
 * Cellule d'objectif. Un horizon « non concerné » n'attend rien : la cellule
 * reste éditable — la collectivité peut vouloir commenter — mais ne porte pas
 * le marqueur de saisie requise.
 *
 * Le brouillon vaut `null` tant que rien n'est saisi : l'affichage retombe
 * alors sur la valeur serveur. Sans cela, un brouillon figé au premier rendu
 * réécrivait une valeur périmée dès la fermeture suivante de la cellule.
 */
const ObjectifCell = ({
  thematiqueLabel,
  horizonLabel,
  value,
  isRequis,
  isReadonly,
  onCommit,
}: {
  thematiqueLabel: string;
  horizonLabel: string;
  value: string | null;
  /** Objectif attendu et pas encore saisi. */
  isRequis: boolean;
  isReadonly: boolean;
  onCommit: (next: string) => void;
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const texte = draft ?? value ?? '';

  return (
    <TableCell
      className={cellBorderClassName}
      canEdit={!isReadonly}
      aria-label={viewsLabels.demarcheVulnerabiliteCelluleObjectifs({
        thematique: thematiqueLabel,
        horizon: horizonLabel,
        renseigne: Boolean(value),
        isRequis,
      })}
      edit={{
        floatingMatchReferenceHeight: false,
        onClose: () => {
          if (draft !== null && draft.trim() !== (value ?? '').trim()) {
            onCommit(draft.trim());
          }
          setDraft(null);
        },
        renderOnEdit: ({ openState }) => (
          <TableCellTextarea
            value={texte}
            maxLength={OBJECTIFS_MAX_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            closeEditing={() => openState.setIsOpen(false)}
            placeholder={viewsLabels.demarcheVulnerabiliteObjectifs}
            className="text-primary-9"
          />
        ),
      }}
    >
      <span
        className={`line-clamp-3 text-sm ${
          value ? 'text-primary-9' : 'text-grey-7'
        }`}
      >
        {value ||
          (isReadonly ? '' : viewsLabels.demarcheVulnerabiliteObjectifs)}
        {isRequis && (
          <>
            {' '}
            <IndicateurValeurRequiseMarker />
          </>
        )}
      </span>
    </TableCell>
  );
};

/**
 * Ligne d'ajout d'une thématique, ou d'une sous-thématique sous sa parente : son
 * nom s'écrit sur place, comme celui d'une pièce additionnelle. Vide, elle
 * disparaît ; saisie, elle s'ajoute au blur ou à Entrée. Un libellé refusé garde
 * la ligne ouverte pour être corrigé.
 */
const AjouterThematiqueRow = ({
  parent,
  onAdd,
  onClose,
}: {
  parent: DemarchePcaetVulnerabiliteThematique | null;
  onAdd: (label: string) => Promise<AddThematiqueFailure | null>;
  onClose: () => void;
}) => {
  const [valeur, setValeur] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const erreurId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const soumettre = async () => {
    const trimmed = valeur.trim();
    if (trimmed.length === 0) {
      onClose();
      return;
    }
    if (isPending) {
      return;
    }
    setIsPending(true);
    setErreur(null);
    const echec = await onAdd(trimmed);
    setIsPending(false);
    if (echec === null) {
      onClose();
      return;
    }
    setErreur(
      echec === 'THEMATIQUE_DEJA_EXISTANT'
        ? viewsLabels.demarcheVulnerabiliteThematiqueDejaExistant
        : viewsLabels.mutationError
    );
  };

  const isEnfant = parent !== null;
  const dataTestSuffix = isEnfant ? `-${parent.id}` : '';

  return (
    <TableRow
      data-test={`demarches.pcaet.vulnerabilite.brouillon${dataTestSuffix}`}
    >
      <TableCell
        pinnedLeft
        className={cn('pr-2 font-medium', cellBorderClassName)}
      >
        {isEnfant && <TableTreeBranch isLast />}
        <div className={cn({ [tableTreeChildIndentClassName]: isEnfant })}>
          <div className="flex items-center gap-1">
            {!isEnfant && <TableTreeTogglePlaceholder />}
            <Input
              ref={inputRef}
              type="text"
              displaySize="xs"
              containerClassname="grow"
              value={valeur}
              maxLength={VULNERABILITE_THEMATIQUE_LABEL_MAX}
              aria-label={
                isEnfant
                  ? viewsLabels.demarcheVulnerabiliteAjouterSousThematiqueNomme(
                      {
                        parent: parent.label,
                      }
                    )
                  : viewsLabels.demarcheVulnerabiliteNomThematique
              }
              placeholder={
                isEnfant
                  ? viewsLabels.demarcheVulnerabiliteNomSousThematique
                  : viewsLabels.demarcheVulnerabiliteNomThematique
              }
              aria-invalid={erreur !== null}
              aria-describedby={erreur === null ? undefined : erreurId}
              onChange={(e) => {
                setValeur(e.target.value);
                setErreur(null);
              }}
              onBlur={() => void soumettre()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void soumettre();
                }
                if (e.key === 'Escape') {
                  onClose();
                }
              }}
              data-test={`demarches.pcaet.vulnerabilite.brouillon-input${dataTestSuffix}`}
            />
          </div>
          {erreur !== null && (
            <p
              id={erreurId}
              role="alert"
              className="mt-1 mb-0 text-xs text-error-1"
            >
              {erreur}
            </p>
          )}
        </div>
      </TableCell>
      {NIVEAU_COLUMNS.map((col) => (
        <TableCell key={col.key} className={cellBorderClassName} />
      ))}
      {OBJECTIF_COLUMNS.map((col) => (
        <TableCell key={col.key} className={cellBorderClassName} />
      ))}
    </TableRow>
  );
};

type Props = {
  vulnerabilite: DemarchePcaetVulnerabilite;
  edition?: Omit<DiagnosticVulnerabiliteEdition, 'autosaveStatus'>;
};

const noop = () => undefined;
const READONLY_ACTIONS: Omit<DiagnosticVulnerabiliteEdition, 'autosaveStatus'> =
  {
    setLigne: noop,
    addThematique: async () => null,
    updateThematique: noop,
    removeThematique: noop,
  };

/** Corbeille de la case de la thématique. */
const SupprimerThematiqueButton = ({
  thematique,
  enfants,
  onRemove,
}: {
  thematique: DemarchePcaetVulnerabiliteThematique;
  enfants: number;
  onRemove: () => void;
}) => (
  <Modal
    title={viewsLabels.demarcheVulnerabiliteSupprimerThematiqueTitre}
    subTitle={viewsLabels.demarcheVulnerabiliteSupprimerThematiqueDescription({
      label: thematique.label,
      enfants,
    })}
    render={({ close }) => (
      <ModalFooterOKCancel
        btnCancelProps={{ onClick: close }}
        btnOKProps={{
          // Une action destructrice se nomme : « Valider » ne dit pas ce
          // qu'on valide.
          children:
            viewsLabels.demarcheVulnerabiliteSupprimerThematiqueConfirmer,
          onClick: () => {
            onRemove();
            close();
          },
        }}
      />
    )}
  >
    <Button
      icon="delete-bin-line"
      variant="white"
      size="xs"
      className="text-grey-8 opacity-60 transition-opacity hover:text-error-1 group-hover:opacity-100 group-focus-within:opacity-100"
      aria-label={viewsLabels.demarcheVulnerabiliteSupprimerThematiqueNomme({
        label: thematique.label,
      })}
      title={viewsLabels.demarcheVulnerabiliteSupprimerThematique}
    />
  </Modal>
);

/**
 * Première colonne. Les deux boutons se rangent à droite de la case de la
 * thématique : au bout de la ligne ils imposaient un défilement horizontal, et
 * à gauche ils empiétaient sur le libellé. Le créneau est réservé sur toutes
 * les lignes pour que les libellés restent alignés.
 *
 * Une sous-thématique se met en retrait, et tout ce que la collectivité a
 * ajouté se teinte : sans cela, rien ne distingue à l'œil ce qui relève du
 * cadre réglementaire de ce qu'elle a écrit elle-même.
 */
const ThematiqueCell = ({
  row,
  isReadonly,
  onRename,
  onRemove,
  onAddEnfant,
  onToggle,
}: {
  row: VulnerabiliteRow;
  isReadonly: boolean;
  onRename: (label: string) => void;
  onRemove: () => void;
  onAddEnfant: () => void;
  onToggle: () => void;
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const {
    thematique,
    isEnfant,
    isDernierEnfant,
    peutRecevoirEnfant,
    nombreEnfants,
    isReplie,
    parentLabel,
  } = row;
  const isEditable = !isReadonly && !thematique.isSocle;

  const contenu = (
    <>
      {isEnfant && <TableTreeBranch isLast={isDernierEnfant} />}
      <div
        className={cn('flex items-center gap-1', {
          [tableTreeChildIndentClassName]: isEnfant,
        })}
      >
        {nombreEnfants > 0 ? (
          <TableTreeToggle
            isExpanded={!isReplie}
            onToggle={onToggle}
            label={
              isReplie
                ? viewsLabels.demarcheVulnerabiliteDeplierThematique({
                    label: thematique.label,
                    enfants: nombreEnfants,
                  })
                : viewsLabels.demarcheVulnerabiliteReplierThematique({
                    label: thematique.label,
                  })
            }
            dataTest={`demarches.pcaet.vulnerabilite.replier-button-${
              thematique.code ?? thematique.id
            }`}
          />
        ) : (
          !isEnfant && <TableTreeTogglePlaceholder />
        )}
        <span className="grow text-sm text-primary-9">{thematique.label}</span>
        {parentLabel !== null && (
          // Les traits d'arborescence sont décoratifs : sans cela,
          // « Sécheresse » s'entend sans qu'on sache de quoi elle relève.
          // Voisine du libellé, et non dans son nœud, pour ne pas polluer le
          // texte visible sur lequel les tests et la recherche s'appuient.
          <span className="sr-only">
            {viewsLabels.demarcheVulnerabiliteSousThematiqueDe({
              parent: parentLabel,
            })}
          </span>
        )}
        {/*
          Le clic est arrêté avant la cellule : celle-ci ouvre l'édition du
          libellé en ligne, qui volerait le focus au champ de la ligne d'ajout
          — on se retrouvait à taper dans les deux à la fois.
        */}
        <span
          className="flex w-12 shrink-0 justify-end"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {!isReadonly && peutRecevoirEnfant && (
            // Dans la case de la parente, le libellé ne tiendrait pas : l'icône
            // porte le nom accessible, comme la corbeille voisine.
            <Button
              icon="add-line"
              variant="white"
              size="xs"
              className="text-grey-8 opacity-60 transition-opacity hover:text-info-1 group-hover:opacity-100 group-focus-within:opacity-100"
              aria-label={viewsLabels.demarcheVulnerabiliteAjouterSousThematiqueNomme(
                { parent: thematique.label }
              )}
              title={viewsLabels.demarcheVulnerabiliteAjouterSousThematique}
              onClick={onAddEnfant}
              dataTest={`demarches.pcaet.vulnerabilite.ajouter-sous-thematique-button-${thematique.id}`}
            />
          )}
          {isEditable && (
            <SupprimerThematiqueButton
              thematique={thematique}
              enfants={nombreEnfants}
              onRemove={onRemove}
            />
          )}
        </span>
      </div>
    </>
  );

  const className = cn('pr-2 font-medium', cellBorderClassName);

  if (!isEditable) {
    return (
      <TableCell pinnedLeft className={className}>
        {contenu}
      </TableCell>
    );
  }

  return (
    <TableCell
      pinnedLeft
      className={className}
      canEdit
      aria-label={viewsLabels.demarcheVulnerabiliteCelluleThematique({
        label: thematique.label,
      })}
      edit={{
        floatingMatchReferenceHeight: false,
        onClose: () => {
          const trimmed = draft?.trim();
          if (trimmed && trimmed !== thematique.label) {
            onRename(trimmed);
          }
          setDraft(null);
        },
        renderOnEdit: ({ openState }) => (
          <TableCellTextarea
            value={draft ?? thematique.label}
            maxLength={VULNERABILITE_THEMATIQUE_LABEL_MAX}
            onChange={(e) => setDraft(e.target.value)}
            closeEditing={() => openState.setIsOpen(false)}
            placeholder={
              isEnfant
                ? viewsLabels.demarcheVulnerabiliteNomSousThematique
                : viewsLabels.demarcheVulnerabiliteNomThematique
            }
            className="text-primary-9"
          />
        ),
      }}
    >
      {contenu}
    </TableCell>
  );
};

/**
 * Tableau des niveaux de vulnérabilité par thématique et des objectifs
 * d'adaptation associés. Chaque horizon se saisit pour lui seul ; les
 * thématiques du socle ne se retirent pas, « non concerné » en tient lieu.
 */
export const VulnerabiliteTable = ({ vulnerabilite, edition }: Props) => {
  const isReadonly = edition === undefined;
  const { setLigne, addThematique, updateThematique, removeThematique } =
    edition ?? READONLY_ACTIONS;

  // Repli de confort, propre à l'écran : rien ne le persiste, une grappe
  // repliée n'est pas une donnée du dépôt.
  const [repliees, setRepliees] = useState<ReadonlySet<number>>(new Set());

  const basculerRepli = (thematiqueId: number) =>
    setRepliees((precedent) => {
      const suivant = new Set(precedent);
      if (!suivant.delete(thematiqueId)) {
        suivant.add(thematiqueId);
      }
      return suivant;
    });

  const rows = toVulnerabiliteRows(vulnerabilite, repliees);

  // Ligne en cours de nommage : `parent` à null pour une thématique de premier
  // niveau, sa parente pour une sous-thématique.
  const [ajout, setAjout] = useState<{
    parent: DemarchePcaetVulnerabiliteThematique | null;
  } | null>(null);

  const ouvrirAjout = (parent: DemarchePcaetVulnerabiliteThematique | null) => {
    if (parent !== null) {
      // La ligne s'ouvre sous la dernière sous-thématique : la grappe repliée
      // la cacherait.
      setRepliees((precedent) => {
        const suivant = new Set(precedent);
        suivant.delete(parent.id);
        return suivant;
      });
    }
    setAjout({ parent });
  };

  // Ne referme que la ligne qui le demande : un ajout qui aboutit après le blur
  // ne doit pas fermer celle qu'on vient d'ouvrir ailleurs.
  const fermerAjout = (parentId: number | null) =>
    setAjout((courant) =>
      courant !== null && (courant.parent?.id ?? null) === parentId
        ? null
        : courant
    );

  const parentAjout = ajout?.parent ?? null;
  const isAjoutRacineOuvert = ajout !== null && ajout.parent === null;

  return (
    <div>
      {/* Région défilante atteignable au clavier (WCAG 2.1.1). */}
      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label={viewsLabels.demarcheVulnerabiliteTableauAriaLabel}
      >
        <Table
          role="grid"
          aria-label={viewsLabels.demarcheVulnerabiliteTableauAriaLabel}
        >
          <colgroup>
            {/* La première colonne loge le chevron de repli à gauche, les
                boutons d'ajout et de retrait dans sa marge droite. */}
            <col className="w-64" />
            {NIVEAU_COLUMNS.map((col) => (
              <col key={col.key} className="w-44" />
            ))}
            {OBJECTIF_COLUMNS.map((col) => (
              <col key={col.key} className="w-80" />
            ))}
          </colgroup>
          <TableHead>
            <tr>
              <TableHeaderCell
                scope="col"
                title={viewsLabels.demarcheVulnerabiliteThematiques}
                pinnedLeft
                className={cellBorderClassName}
              />
              {NIVEAU_COLUMNS.map((col) => (
                <TableHeaderCell
                  key={col.key}
                  scope="col"
                  title={col.label}
                  className={cellBorderClassName}
                />
              ))}
              {OBJECTIF_COLUMNS.map((col) => (
                <TableHeaderCell
                  key={col.key}
                  scope="col"
                  className={cellBorderClassName}
                  title={
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      <InfoTooltip
                        label={viewsLabels.demarcheVulnerabiliteObjectifsAide}
                        activatedBy="click"
                        size="xs"
                      />
                    </span>
                  }
                />
              ))}
            </tr>
          </TableHead>
          <tbody>
            {rows.map((row) => {
              const { thematique, ligne } = row;
              // La ligne d'ajout d'une sous-thématique ferme la grappe de sa
              // parente : elle prend le coude de la dernière sous-thématique.
              const precedeAjoutEnfant =
                parentAjout !== null &&
                (row.isEnfant
                  ? row.isDernierEnfant &&
                    thematique.parentId === parentAjout.id
                  : thematique.id === parentAjout.id &&
                    row.nombreEnfants === 0);
              return (
                <Fragment key={thematique.id}>
                  <TableRow
                    className="text-sm"
                    data-test={`demarches.pcaet.vulnerabilite.row-${
                      thematique.code ?? thematique.id
                    }`}
                  >
                    <ThematiqueCell
                      row={
                        precedeAjoutEnfant && row.isEnfant
                          ? { ...row, isDernierEnfant: false }
                          : row
                      }
                      isReadonly={isReadonly}
                      onRename={(label) =>
                        updateThematique(thematique.id, label)
                      }
                      onRemove={() => removeThematique(thematique.id)}
                      onAddEnfant={() => ouvrirAjout(thematique)}
                      onToggle={() => basculerRepli(thematique.id)}
                    />
                    {NIVEAU_COLUMNS.map((col) => (
                      <NiveauCell
                        key={col.key}
                        thematiqueLabel={thematique.label}
                        horizonLabel={col.label}
                        niveau={ligne[col.key]}
                        isRequis={thematique.requis && ligne[col.key] === null}
                        isReadonly={isReadonly}
                        onChange={(valeur) =>
                          setLigne({
                            thematiqueId: thematique.id,
                            niveau: { horizon: col.horizon, valeur },
                          })
                        }
                      />
                    ))}
                    {OBJECTIF_COLUMNS.map((col) => (
                      <ObjectifCell
                        key={col.key}
                        thematiqueLabel={thematique.label}
                        horizonLabel={col.horizon}
                        value={ligne[col.key]}
                        isRequis={
                          thematique.requis &&
                          isVulnerabiliteObjectifRequis(ligne[col.niveauKey]) &&
                          !ligne[col.key]?.trim()
                        }
                        isReadonly={isReadonly}
                        onCommit={(texte) =>
                          setLigne({
                            thematiqueId: thematique.id,
                            [col.key]: texte,
                          })
                        }
                      />
                    ))}
                  </TableRow>
                  {!isReadonly && precedeAjoutEnfant && (
                    <AjouterThematiqueRow
                      parent={parentAjout}
                      onAdd={(label) => addThematique(label, parentAjout.id)}
                      onClose={() => fermerAjout(parentAjout.id)}
                    />
                  )}
                </Fragment>
              );
            })}
            {!isReadonly && isAjoutRacineOuvert && (
              <AjouterThematiqueRow
                parent={null}
                onAdd={(label) => addThematique(label)}
                onClose={() => fermerAjout(null)}
              />
            )}
            {!isReadonly && !isAjoutRacineOuvert && (
              <tr>
                <td
                  colSpan={1 + NIVEAU_COLUMNS.length + OBJECTIF_COLUMNS.length}
                  className="px-4 py-3 border-t border-grey-4"
                >
                  <Button
                    variant="link"
                    size="xs"
                    icon="add-line"
                    onClick={() => ouvrirAjout(null)}
                    dataTest="demarches.pcaet.vulnerabilite.ajouter-thematique-button"
                  >
                    {viewsLabels.demarcheVulnerabiliteAjouterThematique}
                  </Button>
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      </div>

      <p className="flex items-center gap-2 text-xs text-grey-7 mt-2 mb-0">
        <IndicateurValeurRequiseMarker />
        {viewsLabels.demarcheVulnerabiliteRequisLegende}
      </p>
    </div>
  );
};
