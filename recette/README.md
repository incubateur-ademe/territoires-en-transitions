# Recette

Ce dossier est lu par [Ronde](https://ronde.mingacommons.com), l'outil qui guide les testeurs
pendant une recette.

- `notebooks/` : les **cahiers de recette**, un par fournée. Le développeur l'écrit dans sa PR.
- `scenarios/<module>/<ID>.md` : les scénarios à rejouer d'une fournée à l'autre. Vide pour
  l'instant.
- `ronde.yaml` : les domaines de la plateforme et les comptes de test.
- `environment.yaml` : le workflow que Ronde lance pour monter une preview.

## Recetter une fournée

1. **Développeur** : ajouter `recette/notebooks/<fournée>.md` dans la PR, avant de demander la
   recette.
2. **Testeur** : dans Ronde, préparer une ronde, choisir la branche et son cahier, puis la base de
   départ. Ronde monte la preview (comptez le temps d'un build), puis déroule les scénarios.
3. Le verdict rendu, retirer le cahier de la PR. Un scénario à garder devient un fichier de
   `scenarios/`.

Il faut une PR ouverte, même en brouillon : une preview est rattachée à un numéro de PR. Monter
une preview depuis Ronde efface les données saisies sur la preview précédente de la même PR.

Deux bases de départ :

- `seed` : les données de test, avec les comptes de `ronde.yaml` (mots de passe dans
  [`data_layer/seed/fakes`](../data_layer/seed/fakes/README.md)) ;
- `prod-anon` : la copie pseudonymisée de la prod, pour les volumes réels. Les comptes de
  `ronde.yaml` n'y existent pas ; s'y connecter comme l'explique
  [`infra/README.md`](../infra/README.md#previews). Des noms peuvent subsister dans les textes
  libres : attention aux captures d'écran jointes dans Ronde.

## Écrire un cahier

Viser une trentaine de minutes : les parcours que la fournée change, et ce qu'elle risque de
casser. Une étape par geste, un résultat que l'on peut voir à l'écran.

```markdown
---
title: Suivi des indicateurs d'un plan
persona: yolo
seed: seed
---

> Ce que change la fournée, en deux phrases, pour quelqu'un qui n'a pas suivi le développement.

# Consulter le suivi

## Ouvrir le suivi d'un plan

- priority: P0
- estimate: 3

> Un point d'attention pour ce scénario, si besoin.

### Préconditions

La collectivité n° 1 a un plan avec au moins un indicateur.

### Étapes

1. Ouvrir un plan de la collectivité n° 1.
2. Cliquer sur « Suivi ».

### Résultat attendu

La liste des indicateurs du plan s'affiche.

## Consulter le suivi en lecture seule

- persona: yala

### Étapes

1. Ouvrir le même plan.

### Résultat attendu

Aucun bouton de modification n'est proposé.
```

- `persona` : une clé de `ronde.yaml` ; celui de l'en-tête vaut pour tous les scénarios qui n'en
  nomment pas.
- `priority` : `P0` (bloquant), `P1` (par défaut) ou `P2`.
- `estimate` : durée en minutes.
- Un titre `##` suivi de `- uses: <ID>` reprend tel quel un scénario de `scenarios/`.
