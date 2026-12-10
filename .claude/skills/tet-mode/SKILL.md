---
name: tet-mode
description: "Conventions de travail de l'équipe Territoires en Transitions : code, flux PR (commits, rebase, CodeRabbit, CI) et tickets Notion. Utiliser pour /tet-mode ou une demande de travailler selon les conventions de l'équipe."
disable-model-invocation: true
---

# TeT mode

## Code

- Écrire le moins de commentaires possible. Le code fait foi. Un commentaire se désynchronise du code et biaise la lecture de qui l'analyse ensuite.
- Un commentaire dit seulement pourquoi : une contrainte, un choix non évident. Jamais ce que le code fait déjà.

## Tickets Notion

- Ticket donné en lien : lire le ticket, trouver la cause dans le code, puis résumer le diagnostic à l'utilisateur avant de modifier quoi que ce soit.
- Branche liée à un ticket : préfixer son nom par l'ID du ticket, par exemple `TET-8416/cot-premiere-etoile`. Notion relie alors la PR au ticket tout seul. Ne pas ajouter le lien à la main.
- Une fois la correction mergée : poster sur le ticket un commentaire court et non technique. Il dit quel était le souci et comment il a été corrigé. Pas de noms de fichiers, de fonctions ni de tables.

## Commits

- Squasher au nombre minimum de commits avant de pousser. Un seul quand le changement forme un tout. Plusieurs quand ils séparent des sujets distincts, un commit par sujet.
- Après un squash ou un rebase, pousser avec `git push --force-with-lease --force-if-includes`. Si le push est refusé, la branche distante a des commits absents en local : les intégrer avant de réécrire, ne jamais forcer sans ces options.

## Pull requests

- Une PR traite un seul sujet. Un changement hors sujet trouvé en route va sur sa propre branche, dans sa propre PR.
- Rebaser sur `main` avant de pousser. Résoudre les conflits, puis relancer les tests touchés.
- Branche prête : ouvrir la PR sans attendre de feu vert, puis la surveiller jusqu'à ce que la CI passe et que les retours CodeRabbit soient traités.
- CI en échec : lire les logs du job, corriger la cause, pousser. Si l'échec ne vient pas de la PR (test instable, panne d'infra), le dire au lieu de corriger.

## Revues

- CodeRabbit : vérifier chaque commentaire contre le code actuel. S'il est valide, corriger. Puis répondre sur le fil en une ou deux phrases (corrigé, ou pourquoi pas) et résoudre le fil. Pas besoin de demander.
- Reviewer humain : proposer la correction et le texte de réponse à l'utilisateur. Ne pas résoudre le fil soi-même.
