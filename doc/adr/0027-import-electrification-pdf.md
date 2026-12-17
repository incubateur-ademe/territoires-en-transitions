# 27. Importer le canevas Électrification au format PDF

Date : 2026-12-12

Statut : accepté pour cette évolution, qualification avec un modèle réel à effectuer.

Cette décision remplace la restriction DOCX de l'[ADR 0022](0022-initialiser-plan-electrification-depuis-annexe-3.md). Les règles de lecture des cellules de l'[ADR 0026](0026-tolerances-lecture-import-electrification.md), les autorisations et la persistance restent applicables.

## Contexte

Le document signé peut être un PDF exporté ou scanné. Le lecteur PDF commun
recompose des lignes pour l'import générique, tandis que le parser Électrification
utilise les cellules du canevas. Autoriser seulement le MIME ne suffit pas.
L'objectif est de conserver les capacités Word pour les mêmes canevas V1 et V4,
sans étendre ce profil à des feuilles de route de structure arbitraire.

## Décision

- L'admission et le formulaire acceptent DOCX et PDF. La CLI d'évaluation lit les mêmes formats. Le schéma des types acceptés est défini dans le domaine partagé ; les contrôles d'admission, l'extraction, les checkpoints, les extensions et les libellés en dérivent, à partir des métadonnées communes des formats d'import.
- Chaque format déclare ses MIME de lecture, dont le premier est canonique pour la détection et le stockage. Le lecteur en déduit le type sans liste parallèle d'alias. Les MIME déclarés ambigus à l'envoi, comme un CSV annoncé en `application/vnd.ms-excel`, restent soumis au contrôle du contenu avant normalisation.
- La CLI enregistre un adaptateur `EvalProfile` au point d'entrée. Les options, la validation du catalogue, l'extraction et le rapport Électrification restent dans `electrification/eval`. Le parser et le runner communs dépendent du contrat, sans branche spécifique à ce profil. La préparation ne démarre aucun modèle ; le contexte d'exécution fournit la création du fournisseur et le suivi des étapes.
- Les profils déclarent leurs options CLI et leur caractère obligatoire. Le parser commun en dérive l'aide et les erreurs d'options manquantes. La liste des options génériques sert aussi à annoncer et refuser les options incompatibles, sans recopier leurs noms ou valeurs par défaut dans les profils.
- Le lecteur commun conserve les fragments PDF natifs, leurs positions et leurs liens avant recomposition. L'OCR commun fournit les cellules transcrites pour les scans, avec les limites déjà appliquées à l'import.
- Une réponse structurée du modèle reconstitue les paragraphes et tableaux par identifiants de fragments. Le code fournit leur texte et leurs liens. Un fragment inconnu, omis, partagé entre des cellules différentes ou déplacé entre blocs provoque un refus. Les répétitions exactes d'une cellule fusionnée sont conservées. Pour les annotations sans texte des scans, seules la présence et la page du bloc sont contrôlables : leurs rectangles ne donnent pas d'ordre relatif fiable avec les lignes OCR. Le rattachement à la bonne cellule reste à vérifier avec le document.
- Les données A/B sorties des tableaux sont refusées. Une page vide ou un échec d'OCR bloque l'import pour éviter de créer un plan partiel. Le document Word reste une solution de repli explicite.
- Les nombres nus restent dans les fragments, même isolés dans une marge. Seule une pagination explicite cohérente avec le numéro et le nombre de pages, en bord de page et hors d'une ligne de tableau OCR, est retirée avant reconstruction.
- Les tableaux reconstitués passent par les parsers existants, puis les mêmes contrôles de sources, références, catalogue, droits et valeurs. Un avertissement demande de comparer le résultat avec le PDF.
- Le checkpoint accepte `docx` et `pdf`. Sa structure reste compatible avec les checkpoints Word existants. La reprise résout les références à nouveau, sans relire le document ni rappeler le modèle.

## Conséquences

Le PDF nécessite un appel de reconstruction, en plus de l'OCR éventuel et des
interprétations ciblées. Les contrôles techniques empêchent l'invention de texte
par la reconstruction ; ils ne prouvent ni la qualité de l'OCR ni le bon
rattachement de chaque cellule. Une disposition différente du canevas, des
paragraphes intercalés ou un scan illisible peuvent donc être refusés.

Les tests automatisés utilisent exclusivement un faux LLM. La qualification du
modèle sur des documents réels reste humaine, selon le [guide d'évaluation](../../apps/backend/src/plans/ai-plan-import/eval/README.md#profil-électrification).
