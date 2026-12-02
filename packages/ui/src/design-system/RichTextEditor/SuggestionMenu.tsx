import {
  BlockNoteEditor,
  DefaultSuggestionItem,
  filterSuggestionItems,
} from '@blocknote/core';
import {
  DefaultReactSuggestionItem,
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
} from '@blocknote/react';
import { useCallback } from 'react';

const ENABLED_ITEMS = ['numbered_list', 'bullet_list', 'paragraph', 'emoji'];

const getMenuItems = (
  editor: BlockNoteEditor
): DefaultReactSuggestionItem[] => {
  const items = getDefaultReactSlashMenuItems(editor);
  return items.filter((item) =>
    ENABLED_ITEMS.includes((item as DefaultSuggestionItem).key)
  );
};

export function SuggestionMenu({ editor }: { editor: BlockNoteEditor }) {
  // BlockNote relance le chargement quand getItems change, même si la saisie
  // du menu est inchangée (par exemple lors d'une sauvegarde du commentaire).
  const getItems = useCallback(
    async (query: string) => filterSuggestionItems(getMenuItems(editor), query),
    [editor]
  );

  return (
    <SuggestionMenuController
      triggerCharacter="/"
      getItems={getItems}
      floatingOptions={{
        strategy: 'fixed',
      }}
    />
  );
}
