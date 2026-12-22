'use client';

import { INDICATEUR_TITRE_MAX_LENGTH } from '@/app/indicateurs/indicateurs/indicateur-titre.rules';
import { appLabels } from '@/app/labels/catalog';
import { useEffect, useRef, useState, type JSX } from 'react';

type Props = {
  label: string;
  shouldEdit: boolean;
  onRename: ((titre: string) => Promise<void>) | undefined;
  onEditingEnd: () => void;
};

export const SousIndicateurNameEditor = ({
  label,
  shouldEdit,
  onRename,
  onEditingEnd,
}: Props): JSX.Element => {
  const isDesignatedToEdit = shouldEdit && onRename !== undefined;
  const [isEditing, setIsEditing] = useState(isDesignatedToEdit);
  // La ligne peut exister avant d'être désignée : l'édition s'ouvre alors une
  // seule fois, et pas après que l'utilisateur l'a refermée.
  const [hasStartedEditing, setHasStartedEditing] =
    useState(isDesignatedToEdit);
  const [draft, setDraft] = useState(label);
  const [pendingLabel, setPendingLabel] = useState<string>();
  const displayedLabel = pendingLabel ?? label;
  const isFinishedRef = useRef(false);
  const shouldRefocusRef = useRef(false);
  const renameButtonRef = useRef<HTMLButtonElement>(null);

  if (isDesignatedToEdit && !hasStartedEditing) {
    setHasStartedEditing(true);
    setDraft(displayedLabel);
    setIsEditing(true);
  }

  const startEditing = (): void => {
    isFinishedRef.current = false;
    setHasStartedEditing(true);
    setDraft(displayedLabel);
    setIsEditing(true);
  };

  useEffect(() => {
    if (!isEditing && shouldRefocusRef.current) {
      shouldRefocusRef.current = false;
      renameButtonRef.current?.focus();
    }
  }, [isEditing]);

  const stopEditing = (): void => {
    isFinishedRef.current = true;
    setIsEditing(false);
    onEditingEnd();
  };
  const commit = (): void => {
    if (isFinishedRef.current) {
      return;
    }
    const titre = draft.trim();
    if (onRename !== undefined && titre !== '' && titre !== displayedLabel) {
      setPendingLabel(titre);
      void onRename(titre).finally(() => setPendingLabel(undefined));
    }
    setDraft(label);
    stopEditing();
  };
  const cancel = (): void => {
    if (isFinishedRef.current) {
      return;
    }
    setDraft(label);
    stopEditing();
  };

  if (isEditing) {
    return (
      <input
        type="text"
        className="-ml-1 block h-6 min-w-0 max-w-[calc(100%+0.25rem)] rounded bg-white px-1 font-bold text-grey-8 outline-none ring-1 ring-primary-5"
        style={{ width: `calc(${draft.length + 1}ch + 0.5rem)` }}
        autoFocus
        aria-label={appLabels.indicateurSousIndicateurNom}
        maxLength={INDICATEUR_TITRE_MAX_LENGTH}
        value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            shouldRefocusRef.current = true;
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            shouldRefocusRef.current = true;
            cancel();
          }
        }}
      />
    );
  }

  if (onRename === undefined) {
    return (
      <span
        className="block truncate font-bold leading-6 text-grey-8"
        title={label}
      >
        {label}
      </span>
    );
  }

  return (
    <button
      ref={renameButtonRef}
      type="button"
      className="group/name flex w-full cursor-text text-left font-bold text-grey-8"
      title={displayedLabel}
      aria-label={appLabels.indicateurSousIndicateurRenommer({
        label: displayedLabel,
      })}
      onClick={startEditing}
    >
      <span className="-ml-1 h-6 min-w-0 max-w-full truncate rounded px-1 leading-6 group-hover/name:bg-grey-3">
        {displayedLabel}
      </span>
    </button>
  );
};
