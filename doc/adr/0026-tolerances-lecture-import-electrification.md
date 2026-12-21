# 26. Tolérer les variantes de saisie du document Électrification

Date : 2026-12-03

Statut : accepté pour cette correction, qualification avec un modèle réel à effectuer.

Cette décision remplace les règles de lecture strictes de l'[ADR 0022](0022-initialiser-plan-electrification-depuis-annexe-3.md) pour les champs décrits ci-dessous. Les décisions de résolution des références, d'autorisation et de persistance restent applicables.

## Contexte

La [recette du 3 décembre](https://app.notion.com/p/4156523d57d780a9bf20ec12b9bae893#42b6523d57d78097bdabc84efe73c230) signale 56 erreurs sur un document rempli. Des marqueurs d'absence et des variantes de dates ou de libellés bloquent des informations pourtant exploitables. Audrey ajoute les statuts "Déjà commencé" et "Atteint", la fiche exemple et les réponses qualitatives aux engagements.

Les changements incompatibles ont été acceptés pour cette livraison. L'ensemble est livré dans une seule PR. Les nombres annoncés dans la recette ne constituent pas une validation du nouveau code.

## Décision

- Seuls les cellules vides et les séparateurs conventionnels sont lus comme absents sans IA. Les formulations libres passent par l'interprétation existante, même sans chiffre, avec le contexte du champ. Elle distingue une valeur présente, une absence déclarée et une information incertaine ; une incertitude ne devient pas une absence. Aucun dictionnaire de formulations françaises n'est maintenu. Zéro et Non restent des valeurs. Une ligne entièrement absente est ignorée ; un indicateur renseigné reste importé sans observation, sans warning pour une absence déclarée.
- Les dates courantes restent déterministes. Une année à deux chiffres désigne 20AA. Un mois, un trimestre, un semestre ou une année désignent le premier jour en début et le dernier jour en fin, y compris pour les sous-actions.
- Une date illisible ou ambiguë est omise avec un warning contenant le texte original. Une date antérieure de plus de dix ans à l'année de lecture est conservée et signalée à vérifier. Ce seuil est une aide à la recette, pas une règle d'éligibilité. Pour les inversions, voir la [décision du 21 décembre](#corrections-dans-le-formulaire).
- Le mapping des statuts existant est partagé avec l'import générique. "Déjà commencé" donne "En cours" et "Atteint" donne "Réalisé". Un avancement saisi dans le calendrier peut fournir le statut sans inventer de date. Un statut explicite différent est conservé et le conflit signalé. Un objectif atteint dans une cellule d'indicateur ne fournit aucun statut de fiche.
- Les libellés du canevas sont comparés après normalisation des espaces, accents et casse. Toute autre variante est rapprochée par IA uniquement des champs proposés par le canevas, avec un warning, sans exception locale sur un mot ou un numéro ajouté au libellé. Une absence de correspondance unique reste bloquante. Les valeurs et références des cellules ne sont pas réécrites.
- L'aide IA peut aussi reconnaître qu'une date n'est pas encore fixée, ou isoler une date dans un texte libre. Le code exige une citation exacte, une date ou période reconnue et aucun autre nombre laissé de côté. Le modèle doit refuser les alternatives, conditions, négations et instructions. Le contrôle technique ne prouve pas à lui seul l'équivalence sémantique.
- Un numéro d'axe suivi d'une ponctuation est accepté. Un sous-axe dont le format n'est pas reconnu devient un sous-axe libre, signalé dans le compte rendu. Les codes reconnus restent soumis aux contrôles de présence et de rattachement du catalogue. Si un libellé de champ comme "Axe 7 & 8" est rapproché du champ Axe, il ne sélectionne aucun de ces numéros : sa valeur reste l'axe renseigné par l'utilisateur.
- Un engagement sélectionné sans valeur chiffrée lisible est conservé sans cible avec un warning. Les valeurs explicites invalides, les unités ou années contradictoires et les contraintes numériques restent contrôlées. La sélection Oui/Non reste obligatoire lorsqu'une ligne est renseignée.
- Pour un engagement qualitatif, l'interprétation existante distingue une information à conserver, une absence déclarée et une incertitude. Une information comme "Site identifié" est conservée à l'identique dans la description de l'action automatique ; une absence déclarée est omise ; une incertitude conserve le texte avec un warning. Aucun objectif ni statut n'en est déduit. Une réponse explicite Oui/Non ou un texte chiffré est conservé directement, car il ne peut pas constituer une absence déclarée au sens de ce contrat.
- La reconnaissance d'une fiche exemple par son contenu est reportée. L'import continue de sélectionner les sections A et B ; la section C dédiée aux exemples reste exclue.
- Pour un indicateur libre quantitatif, une unité déclarée dans le titre ou identifiée dans les valeurs est conservée. L'unité du catalogue s'applique aux références connues ; leur titre n'est pas réinterprété. La déduction par IA d'une unité à partir du titre, retenue le 3 décembre, a été retirée le 21 décembre. Une unité absente reste vide.
- Les déclarations de type et d'unité du titre sont lues au même endroit. La notation "(oui/non)" réutilise le lecteur booléen commun et le marqueur "unité" vient de la configuration documentaire. Un mot entre parenthèses, par exemple "(précaires)", ne constitue pas une déclaration d'unité. Une précision seule comme "(kWh)" reste dans le titre. Des déclarations contradictoires sont refusées, y compris face au catalogue.
- Les erreurs de valeurs citent la saisie ; les diagnostics de lecture distinguent les actions homonymes par leur axe.

## Précisions du 17 décembre 2026 pour les fiches de l'annexe 3

Ces précisions s'appliquent au DOCX et au [PDF](0027-import-electrification-pdf.md).

- Le lecteur reconnaît les variantes typographiques et un deux-points final si le libellé est unique. Une précision entre parenthèses peut changer le sens du champ. Le lecteur soumet donc les autres formulations au modèle avec les seuls libellés possibles à cet endroit du canevas. Le compte rendu signale le rapprochement. Une ambiguïté de structure reste bloquante.
- Dans le champ d'avancement, un pourcentage explicite de 0 à 100 utilise les règles du tableur. Un statut non reconnu est omis avec un avertissement qui conserve le texte saisi et le champ concerné. Sans autre indication exploitable, une nouvelle fiche peut donc recevoir le statut par défaut. Les incohérences de dates restent bloquantes.
- Pour les pilotes et partenaires, une liste de mots isolés risque de confondre un sigle avec une absence. Les puces, points-virgules et sauts de ligne délimitent des groupes. Dans un PDF, une ligne commençant par une minuscule prolonge la précédente. Depuis le 21 décembre 2026, un sigle seul est conservé tel quel. Les points de suspension de fin de liste et la mention "(à confirmer)" sont retirés des noms importés après vérification des citations. Le texte original et les citations restent dans le checkpoint. Pour les autres cas, le modèle reçoit les groupes et le libellé du champ par lots pour distinguer les organismes, les noms composés et les absences déclarées.
- Les citations doivent couvrir chaque groupe dans l'ordre. Une virgule ou une barre oblique espacée peut séparer deux noms hors parenthèses et guillemets. Seul un groupe entier sans séparateur ambigu, nombre, booléen explicite ou sigle en majuscules peut être omis comme absence. Les noms sont dédoublonnés.
- Ces champs sont facultatifs. Une incertitude conserve le texte et déclenche un avertissement. En cas d'indisponibilité du modèle ou de citations invalides, le lecteur reprend les groupes d'origine et ne coupe sur une virgule ou une barre oblique espacée que devant une majuscule ou un guillemet. La reprise vérifie à nouveau les citations enregistrées sans rappeler le modèle.

## Corrections dans le formulaire

Décision du 21 décembre 2026. Seuls les engagements incertains nécessitent une réponse pour les nouveaux imports. Les formulaires déjà en attente restent utilisables. Cette décision remplace les règles de correction des dates et des unités du 17 décembre.

- En cas d'inversion, le rapport cite les deux dates au format JJ/MM/AAAA. Si seule la fin est antérieure à l'année courante moins dix ans, le début est conservé. Sinon les deux dates sont omises. Les échéances des sous-actions restent indépendantes.
- L'unité vient du catalogue, d'une déclaration ou des valeurs. Un indicateur libre sans unité est créé sans question ni avertissement. Son titre seul ne déclenche plus de déduction.
- Un résultat exige une valeur et une année. Pour un objectif, l'année de la colonne prévaut. Un écart est signalé, par exemple 93 reste en 2030 si la cellule mentionne 2035. Un objectif complémentaire sans année de colonne doit préciser son année. Une cellule non interprétable reste vide, avec sa saisie dans le compte rendu. L'indicateur et les autres valeurs sont conservés.

Décision du 17 décembre 2026. Pour éviter de faire modifier puis redéposer une
annexe signée, l'import interactif regroupe les points à résoudre en une étape
avant la création du plan. Aucune réponse n'est présélectionnée.

- L'utilisateur corrige les dates inversées ou choisit de laisser les deux dates à compléter. Le compte rendu conserve les valeurs initiales.
- Si l'unité d'un indicateur libre reste inconnue, l'utilisateur la renseigne. Une déclaration explicite d'unité déjà lue dans le titre est retirée du titre créé. Les autres précisions sont conservées.
- Si la correspondance d'un engagement est incertaine ou si l'appel de rapprochement échoue, l'utilisateur peut choisir parmi les candidats du même axe compatibles avec les cibles lues. Une incompatibilité avec la cible d'un candidat exclut ce candidat. Si aucun choix compatible ne reste, l'import est bloqué. Les instructions et les contradictions internes à la cellule bloquent l'import quel que soit le candidat.

Une formulation d'annexe publiée sur un autre axe ne bloque pas la recherche
sur l'axe de la ligne. Un code ou un libellé officiel associé à un autre axe
reste une incohérence. Les cibles des candidats suivent les mêmes règles de
lecture que les engagements reconnus. Seuls les avertissements du candidat
retenu figurent dans le compte rendu.

Chaque option doit permettre d'associer un engagement distinct à chaque ligne.
Si aucune combinaison ne convient, le compte rendu indique le conflit avant la
demande de confirmation.

Le serveur conserve les cellules, les candidats et leurs cibles dans le
checkpoint. Il vérifie la réponse et résout les références avec la version
initiale du catalogue avant toute création. Une reprise ne relance ni l'OCR
ni l'interprétation. L'évaluation CLI reste sans interaction et signale les
erreurs à corriger dans le fichier.

Les sous-actions et les indicateurs peuvent changer d'ordre de colonnes si
leurs en-têtes identifient chaque colonne sans ambiguïté.

## Fourchettes et limites

Le maximum d'une fourchette n'est pas choisi automatiquement : sa signification dépend du sens de variation de l'indicateur. Un engagement ambigu est conservé sans objectif et signalé. Depuis le 21 décembre 2026, une fourchette d'objectif de fiche permet de retenir la borne la plus ambitieuse si le sens est certain. La borne et la saisie sont signalées. Deux choix comme "8 ou 10" ou une fourchette de résultat ne permettent pas cette sélection. La cellule reste vide avec un avertissement. Les codes ou URL inconnus, les champs dupliqués et les structures toujours ambiguës restent bloquants.

Décision du 4 décembre : la détection par copie du contenu officiel, prévue initialement pour écarter un exemple déplacé dans la section B, est reportée. Aucun contenu de fiche exemple n'est maintenu en configuration. Si l'exemple est placé dans la section B, il suit les contrôles d'une fiche ordinaire et peut bloquer l'import avec ses références fictives. Conserver la section C ou retirer l'exemple du document.

## Architecture et reprise

Le lecteur conserve les cellules originales. Les correspondances de libellés et les citations de dates complètent les interprétations numériques existantes. Les titres de section sont reconnus avant leurs champs et colonnes, puis les dates. Les observations peuvent fournir une unité explicite. Une colonne de sous-action ne doit pas être interprétée comme un champ de fiche avant de connaître sa section. L'orchestrateur utilise le même service LLM ; aucun fournisseur, flag ou modèle métier supplémentaire n'est ajouté.

La lecture d'un indicateur assemble son identité, ses observations et son unité. Deux classes de règles distinctes prennent en charge les observations datées et les métadonnées (type déclaré, unités), dans `extract-plan`. Elles réutilisent le lecteur de valeurs et les interprétations existants ; l'adaptateur Word reste responsable des différences de grille entre canevas. Le contrat de checkpoint reste partagé avec les interprétations existantes.

Les libellés du compte rendu sont définis dans la configuration Électrification. Les localisations utilisent des clés d'entités typées ; les champs du canevas et l'année d'objectif réutilisent leur définition documentaire. Les messages contextualisés restent dans les fichiers `*.errors.ts`, sans texte destiné à l'utilisateur construit dans les services de résolution ou de persistance.

Pour un indicateur ou un engagement, une absence déclarée conserve la citation complète de sa cellule. Le code refuse une citation différente, un nombre ou un booléen explicite que cette décision ferait disparaître. La lecture Oui/Non est partagée avec les sélections et observations du formulaire ; la qualification sémantique reste celle du modèle. Les avertissements et les interprétations sont inclus dans le checkpoint documentaire puis ajoutés au compte rendu. La reprise utilise ces décisions sans nouvel appel au modèle et revérifie les références TeT. Le contrat de checkpoint passe à la version 2 : un ancien checkpoint doit être relancé avec le document. Aucun schéma de base ni plan existant n'est migré.

## Qualification

Les tests réutilisent les suites existantes et un LLM simulé : lecture DOCX, résolution, reprise, persistance et conservation des erreurs bloquantes. La recette humaine doit ensuite vérifier le document du 3 décembre avec le catalogue publié et le modèle réel, notamment les dates libres, les libellés rapprochés et les unités déduites des titres. Les citations vérifiées lient les réponses à leurs cellules ; elles ne prouvent pas la justesse sémantique du modèle. Elle reste à réaliser après déploiement.

Vérification locale du 3 décembre après suppression de la règle de préfixe : 252 tests d'extraction, résolution et reprise passent (29,6 s de tests), ainsi que les 29 tests du parcours complet (11,6 s). Le passage ciblé de six cas d'unités prend 5,5 s de tests avec le setup partagé existant. Les ajouts vérifient la lecture du DOCX jusqu'à la préparation du plan et la reprise du checkpoint ; aucun nouveau fichier de tests. TypeScript, lint avec le graphe Nx, formatage et vérification du diff passent.

Après découpage du lecteur d'indicateurs le 3 décembre, les mêmes suites passent sans modification des tests : 252 cas d'extraction et reprise (27,4 s), puis 29 cas du parcours complet (10,0 s), avec LLM simulé. Le comportement, l'agrégation des erreurs et le contrat de checkpoint sont conservés.

Vérification locale du 4 décembre : le test avec le titre contenant "(précaires)" échoue avant correction. Après centralisation des déclarations et suppression de la déduction par parenthèses, 257 tests d'extraction, résolution et reprise passent (27,7 s), ainsi que les 29 tests du parcours complet (14,1 s). Les cinq cas ajoutés vérifient les déclarations contradictoires, entre elles et face au catalogue. Les cas existants couvrent les unités implicites, les refus et la reprise ; les fixtures des tests de persistance déclarent leur unité explicitement. TypeScript, lint avec le graphe Nx, formatage et vérification du diff passent. Aucun nouveau fichier de tests ni appel IA réel.

Après report de la détection de l'exemple le 4 décembre, le test propre à cette détection est supprimé et celui de l'exclusion de la section C est conservé. Les 256 tests d'extraction, résolution et reprise passent (32,0 s), ainsi que les 29 tests du parcours complet (68,0 s), avec LLM simulé.
