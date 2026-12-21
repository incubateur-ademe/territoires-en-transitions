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
- Depuis le 17 décembre 2026, la lecture locale de la grille passe en premier. Sur un export texte, les positions des fragments et les fonds des cellules permettent de retrouver les rangées. Une cellule fusionnée verticalement garde la même source sur chaque rangée couverte si les bords concordent. Sur un scan, on exploite les séparateurs de la transcription OCR et les cellules vides. Un titre de section explicite reste lisible dans une rangée complétée par des cellules vides. Le lecteur raccorde les suites de tableaux entre pages. Dans les sous-actions, une échéance vide conserve sa colonne même si le titre reprend un intertitre du canevas. Si la ligne peut aussi ouvrir une autre section, le lecteur demande une reconstruction de la page. La section C clôt la sélection des données à importer, même si l'exemple reprend les titres A ou B.
- En section B, la paire de champs axe et intitulé confirme le début d'une fiche, dans les deux ordres. Le découpage conserve les champs qui suivent le titre "Rattachement", même avant cette paire. En l'absence de ce titre, la fiche commence au premier champ de la paire. Dans un tableau de sous-actions, les mêmes libellés accompagnés de dates ou de cellules vides restent des titres de sous-actions. Si les deux échéances sont en texte libre, le lecteur demande une reconstruction de la page et conserve les limites de tableaux obtenues.
- Lorsqu'un intitulé de fiche se poursuit sur la page suivante, le lecteur rattache la première ligne du tableau au titre si la cellule de libellé est vide et sans lien et si la seconde cellule contient du texte. Un champ avec son propre libellé reste distinct. Cette règle exclut les sous-actions.
- Si la grille est absente ou ambiguë, le modèle reçoit uniquement les pages à reconstruire, une page à la fois depuis le 21 décembre 2026. Pour chaque page incertaine, l'attente d'une place et du quota du modèle est limitée à 60 secondes. La reconstruction dispose ensuite de 60 secondes à partir du premier appel, relances comprises. Le regroupement par deux avec un délai partagé avait interrompu la lecture dès les premières pages. Les coordonnées transmises sont arrondies, les coordonnées sources restent intactes. Une réponse structurée du modèle reconstitue les paragraphes et tableaux par identifiants de fragments. Le code fournit leur texte et leurs liens. Le lecteur refuse les fragments inconnus, omis ou partagés entre des cellules différentes. Il vérifie que les plages d'identifiants des blocs sont ordonnées et sans chevauchement. Un fragment en limite de bloc peut rester mal rattaché malgré ce contrôle. Les répétitions exactes d'une cellule fusionnée sont conservées. Pour les annotations sans texte des scans, seules la présence et la page du bloc sont contrôlables : leurs rectangles ne donnent pas d'ordre relatif fiable avec les lignes OCR. Le rattachement à la bonne cellule reste à vérifier avec le document.
- Les données A/B sorties des tableaux sont refusées. Depuis le 21 décembre 2026, une page sans texte ni lien dont le rendu confirme le blanc est ignorée. L'absence de transcription seule ne suffit pas. Le rendu utilise les décodeurs JBIG2 et CCITT intégrés à unpdf. Une transcription tronquée peut être relancée une fois dans le délai de la page. Un échec de lecture reste bloquant et le rapport cite les numéros d'origine. Si seul le numéro de page est lisible, le message précise la page à vérifier. Un scan peut contenir du texte en image avec un numéro en texte natif. Le document Word reste une solution de repli explicite.
- Les nombres nus restent dans les fragments, même isolés dans une marge. Seule une pagination explicite cohérente avec le numéro et le nombre de pages, en bord de page et hors d'une ligne de tableau OCR, est retirée avant reconstruction.
- Les tableaux reconstitués passent par les parsers existants, puis les mêmes contrôles de sources, références, catalogue, droits et valeurs. Un avertissement demande de comparer le résultat avec le PDF.
- Le checkpoint accepte `docx` et `pdf`. Il conserve les [corrections en attente](0026-tolerances-lecture-import-electrification.md#corrections-dans-le-formulaire) le cas échéant. La reprise résout les références à nouveau, sans relire le document ni rappeler le modèle.

## Conséquences

### Convention signée et tableau des engagements

Le 21 décembre 2026, la lecture du scan DRAGA en préprod a atteint la
reconstruction du tableau de la page 9. L'appel a dépassé 60 secondes.
La page contient aussi la fin de l'annexe précédente. La transcription OCR
de cet essai n'est pas disponible pour confirmer la forme des colonnes.

Le lecteur PDF reconnaît aussi le titre "Annexe 3 - Engagements" sans lettre A.
Si les quatre colonnes du canevas suivent ce titre ou le titre A dans le scan,
il isole le tableau du texte qui le précède. Il conserve les cellules vides et
les numéros de page d'origine. Après la ligne de socle commun, il peut écarter
la note finale "Important" et les feuilles portant uniquement le même pied de
page déjà détecté par le normaliseur. Une nouvelle section, une valeur isolée
ou un lien restent à traiter. Les limites de temps de la reconstruction des
pages ambiguës restent inchangées.

### Limites de la lecture

La recette du 17 décembre a montré des échecs de reconstruction du document
complet, y compris après un OCR réussi. Une grille exploitable évite cet appel.
Les scans nécessitent toujours un OCR. Les contrôles techniques empêchent l'invention de texte
par la reconstruction ; ils ne prouvent ni la qualité de l'OCR ni le bon
rattachement de chaque cellule. Une disposition différente du canevas, des
paragraphes intercalés ou un scan illisible peuvent donc être refusés.

Les tests automatisés utilisent exclusivement un faux LLM. La qualification du
modèle sur des documents réels reste humaine, selon le [guide d'évaluation](../../apps/backend/src/plans/ai-plan-import/eval/README.md#profil-électrification).
